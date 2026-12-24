import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { FC_MAX, FC_PICKS, fcFileName, fcInScope, isFcPick, type FcAnswer, type FcFile, type FcQuestion, type FcView } from "./factcheck-core";

/**
 * 0413: the Cosec fact-check page (supabase/181). Like FD Sign's signing links: no sign-in; whoever holds one of
 * the private links in cosec_fc_links (kept only as a SHA-256) can read the questions, answer, add files, edit
 * and delete. Any other address, or a switched-off link, is "page not found". Files go to the private "cosec-factcheck" bucket
 * through a signed upload address and open through one-minute links.
 */

const BUCKET = "cosec-factcheck";
const SETUP = "The fact-check page is being set up (run supabase/181_cosec_factcheck.sql and the questions file).";

export class FcError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

type Me = { label: string; scope: string | null };

/** who holds this link, and (0439) the one client it is for (null: every client) */
async function who(token: unknown): Promise<Me> {
  const t = String(token ?? "");
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(t)) throw new FcError("Not found.", 404);
  const hash = createHash("sha256").update(t).digest("hex");
  const db = supabaseAdmin();
  let r = await db.from("cosec_fc_links").select("label, client").eq("token_hash", hash).is("revoked_at", null).maybeSingle();
  /* before supabase/195 adds the column, every link sees every client, as before */
  if (r.error && /client/.test(r.error.message) && /does not exist|schema cache/.test(r.error.message)) {
    r = (await db.from("cosec_fc_links").select("label").eq("token_hash", hash).is("revoked_at", null).maybeSingle()) as typeof r;
  }
  if (r.error) throw new FcError(/cosec_fc_links/.test(r.error.message) ? SETUP : r.error.message, 503);
  if (!r.data) throw new FcError("Not found.", 404);
  const row = r.data as { label: string; client?: string | null };
  return { label: row.label, scope: row.client?.trim() || null };
}
/** for the page: can this person open it at all (the page 404s otherwise) */
export async function fcAllowed(token: string): Promise<boolean> {
  if (!isAdminClientConfigured()) return false;
  try {
    await who(token);
    return true;
  } catch {
    return false;
  }
}

type QRow = { id: string; client: string; company: string | null; slug: string | null; kind: "q" | "f" | "a"; num: string | null; area: string; due: string | null; found: string; ask: string; docs: unknown; info: boolean };
type ARow = { question_id: string; answer: string; pick: string | null; done_on: string | null; filed_by: string | null; files: unknown; answered_by: string | null; updated_at: string };

const files = (v: unknown): FcFile[] => (Array.isArray(v) ? v.filter((f): f is FcFile => !!f && typeof f === "object" && typeof (f as FcFile).path === "string") : []);

export async function fcView(token: unknown): Promise<FcView> {
  if (!isAdminClientConfigured()) return { ready: false, questions: [], answers: {} };
  const { scope } = await who(token);
  const db = supabaseAdmin();
  const [q, a] = await Promise.all([
    db.from("cosec_fc_questions").select("id, client, company, slug, kind, num, area, due, found, ask, docs, info").order("sort"),
    db.from("cosec_fc_answers").select("question_id, answer, pick, done_on, filed_by, files, answered_by, updated_at"),
  ]);
  if (q.error) throw new FcError(/cosec_fc_questions/.test(q.error.message) ? SETUP : q.error.message, 503);
  const questions: FcQuestion[] = ((q.data ?? []) as QRow[]).filter((r) => fcInScope(r.client, scope)).map((r) => ({ ...r, docs: Array.isArray(r.docs) ? r.docs.map(String) : [] }));
  const mine = new Set(questions.map((x) => x.id));
  const answers: Record<string, FcAnswer> = {};
  for (const r of ((a.data ?? []) as ARow[]).filter((x) => mine.has(x.question_id)))
    answers[r.question_id] = { answer: r.answer, pick: isFcPick(r.pick) ? r.pick : null, doneOn: r.done_on, filedBy: r.filed_by, files: files(r.files), answeredBy: r.answered_by, updatedAt: r.updated_at };
  return { ready: true, questions, answers, scope };
}

/** the question, only if this link may see it (0439: a one-client link sees only that client's questions) */
async function question(id: unknown, scope: string | null): Promise<string> {
  const qid = String(id ?? "");
  const r = await supabaseAdmin().from("cosec_fc_questions").select("id, client").eq("id", qid).maybeSingle();
  if (r.error || !r.data || !fcInScope(String((r.data as { client: string }).client), scope)) throw new FcError("That question could not be found.", 404);
  return qid;
}

/** step 1 of adding a file: a signed address to upload it straight to the private bucket */
export async function fcUploadStart(raw: { t?: unknown; id?: unknown; name?: unknown; size?: unknown }) {
  const { scope } = await who(raw.t);
  const qid = await question(raw.id, scope);
  const size = Number(raw.size);
  if (!Number.isFinite(size) || size <= 0 || size > FC_MAX) throw new FcError("Each file can be up to 25 MB.");
  const name = fcFileName(String(raw.name ?? ""));
  const path = `${qid}/${randomUUID()}-${name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120)}`;
  const up = await supabaseAdmin().storage.from(BUCKET).createSignedUploadUrl(path);
  if (up.error || !up.data?.signedUrl) throw new FcError(/bucket/i.test(up.error?.message ?? "") ? SETUP : "Could not get ready for the upload. Please try again.", 503);
  return { path, name, uploadUrl: up.data.signedUrl };
}

/** save (or replace) the answer; files left out of `files` are removed from storage */
export async function fcSave(raw: { t?: unknown; id?: unknown; answer?: unknown; pick?: unknown; doneOn?: unknown; filedBy?: unknown; files?: unknown }) {
  const { label, scope } = await who(raw.t);
  const qid = await question(raw.id, scope);
  const db = supabaseAdmin();
  const kept = files(raw.files).filter((f) => f.path.startsWith(`${qid}/`) && !f.path.includes(".."));
  for (const f of kept) {
    const folder = f.path.slice(0, f.path.lastIndexOf("/"));
    const file = f.path.slice(f.path.lastIndexOf("/") + 1);
    const found = await db.storage.from(BUCKET).list(folder, { search: file, limit: 1 });
    if (found.error || !found.data?.some((o) => o.name === file)) throw new FcError(`${f.name} did not arrive. Please add it again.`);
  }
  const answer = typeof raw.answer === "string" ? raw.answer.trim().slice(0, 100000) : "";
  const pick = isFcPick(raw.pick) ? raw.pick : null;
  const doneOn = typeof raw.doneOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.doneOn) ? raw.doneOn : null;
  const filedBy = typeof raw.filedBy === "string" && raw.filedBy.trim() ? raw.filedBy.trim().slice(0, 300) : null;
  if (!answer && !pick && !kept.length) throw new FcError("Type an answer, pick one, or add a file first.");
  const before = await db.from("cosec_fc_answers").select("files").eq("question_id", qid).maybeSingle();
  const gone = files(before.data?.files).filter((f) => !kept.some((k) => k.path === f.path));
  const clean = kept.map((f) => ({ path: f.path, name: fcFileName(f.name), size: Number(f.size) || 0, type: String(f.type ?? "").slice(0, 100) }));
  const up = await db.from("cosec_fc_answers").upsert({ question_id: qid, answer, pick, done_on: doneOn, filed_by: filedBy, files: clean, answered_by: label, updated_at: new Date().toISOString() });
  if (up.error) throw new FcError(up.error.message, 500);
  if (gone.length) await db.storage.from(BUCKET).remove(gone.map((f) => f.path));
  return { ok: true };
}

export async function fcDelete(token: unknown, id: unknown) {
  const { scope } = await who(token);
  const qid = await question(id, scope);
  const db = supabaseAdmin();
  const before = await db.from("cosec_fc_answers").select("files").eq("question_id", qid).maybeSingle();
  await db.from("cosec_fc_answers").delete().eq("question_id", qid);
  const gone = files(before.data?.files);
  if (gone.length) await db.storage.from(BUCKET).remove(gone.map((f) => f.path));
  return { ok: true };
}

/** a link to one attached file that works for one minute */
export async function fcOpen(token: unknown, path: unknown) {
  const { scope } = await who(token);
  const p = String(path ?? "");
  if (!/^[a-z0-9-]{3,120}\//.test(p) || p.includes("..")) throw new FcError("Bad file.");
  await question(p.slice(0, p.indexOf("/")), scope);
  const s = await supabaseAdmin().storage.from(BUCKET).createSignedUrl(p, 60);
  if (s.error || !s.data?.signedUrl) throw new FcError("That file could not be opened.", 404);
  return { url: s.data.signedUrl };
}

export { FC_PICKS };
