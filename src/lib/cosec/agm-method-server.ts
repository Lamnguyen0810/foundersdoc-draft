import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { generateDraft } from "@/lib/ai/provider";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { teamNotice } from "@/lib/sign/slack";
import { cosecChannel } from "./access";
import { getDemo, setDemo } from "./demo-store";
import { AGM_AI_SYSTEM, agmAiUser, answerLine, checkAnswer, isWay, longDay, mergeAi, planOf, readByRule, withPlan } from "./agm-method";
import { SITE_SENDER, type SenderProfile } from "./sender";
import type { AgmReview, AgmWay, CosecCompany, CosecData } from "./types";

/**
 * 0429: "How will the AGM be held?", the parts that need the server: reading the constitution (by rule, and by
 * AI when COSEC_CONSTITUTION_AI=on, since that sends the constitution to the AI provider), the private links
 * in public.cosec_agm_links (supabase/192, kept only as a SHA-256), and writing the answer to the file.
 * With no database (local preview), the links and the sample file are kept in memory.
 */

export class AgmError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const SETUP = "The AGM options link is being set up (run supabase/192_cosec_agm_method.sql).";
const DAYS = 60;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const todaySg = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
const aiOn = () => (process.env.COSEC_CONSTITUTION_AI ?? "").trim().toLowerCase() === "on";

/* ── Reading the constitution ───────────────────────────────────────── */

export async function reviewConstitution(c: CosecCompany, text: string, doc: string): Promise<AgmReview> {
  const clean = text.replace(/\u0000/g, "").trim();
  if (clean.length < 200) throw new AgmError("Too little text to review. If it is a scanned PDF, paste the constitution's text instead.");
  const rules = readByRule(clean, doc, todaySg());
  if (!aiOn() || c.slug === "demo") return rules;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 45_000);
    const r = await generateDraft({ system: AGM_AI_SYSTEM, user: agmAiUser(c, clean), maxTokens: 1500, temperature: 0, signal: ctl.signal }).finally(() => clearTimeout(timer));
    return mergeAi(rules, r.text, clean);
  } catch {
    return { ...rules, notes: [...rules.notes, "The AI could not be reached, so this is the reading by rule."] };
  }
}

/* ── Private links ──────────────────────────────────────────────────── */

type LinkRow = { token_hash: string; slug: string; fye: string; ways: string[]; created_at: string; answered_at: string | null; revoked_at: string | null };
const g = globalThis as unknown as { __cosecAgmLinks?: Map<string, LinkRow> };
const demoLinks = () => (g.__cosecAgmLinks ??= new Map());
const live = () => isSupabaseConfigured();

export async function createAgmLink(slug: string, fye: string, ways: AgmWay[], by: string): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  const row: LinkRow = { token_hash: hash(token), slug, fye, ways, created_at: new Date().toISOString(), answered_at: null, revoked_at: null };
  if (!live()) {
    demoLinks().set(row.token_hash, row);
    return token;
  }
  if (!isAdminClientConfigured()) throw new AgmError(SETUP, 503);
  const r = await supabaseAdmin().from("cosec_agm_links").insert({ token_hash: row.token_hash, slug, fye, ways, created_by: by.slice(0, 120) });
  if (r.error) throw new AgmError(/cosec_agm_links/.test(r.error.message) ? SETUP : "Could not make the link. Please try again.", 503);
  return token;
}

/** 0433: switch a link off (a send that was cancelled before it reached the client). */
export async function revokeAgmLink(tokenHash: string): Promise<void> {
  if (!/^[0-9a-f]{64}$/.test(tokenHash)) return;
  if (!live()) {
    const l = demoLinks().get(tokenHash);
    if (l) demoLinks().set(tokenHash, { ...l, revoked_at: new Date().toISOString() });
    return;
  }
  if (isAdminClientConfigured()) await supabaseAdmin().from("cosec_agm_links").update({ revoked_at: new Date().toISOString() }).eq("token_hash", tokenHash);
}
export const agmLinkHash = (token: string) => hash(token);

async function linkOf(token: unknown): Promise<LinkRow> {
  const t = String(token ?? "");
  if (!/^[A-Za-z0-9_-]{32}$/.test(t)) throw new AgmError("Not found.", 404);
  let row: LinkRow | undefined;
  if (!live()) row = demoLinks().get(hash(t));
  else {
    if (!isAdminClientConfigured()) throw new AgmError("Not found.", 404);
    const r = await supabaseAdmin().from("cosec_agm_links").select("token_hash, slug, fye, ways, created_at, answered_at, revoked_at").eq("token_hash", hash(t)).maybeSingle();
    if (r.error || !r.data) throw new AgmError("Not found.", 404);
    row = r.data as LinkRow;
  }
  if (!row || row.revoked_at || Date.now() - Date.parse(row.created_at) > DAYS * 86_400_000) throw new AgmError("Not found.", 404);
  return row;
}

type CompanyRow = { slug: string; name: string; uen: string | null; fye: string; registered_office: string | null; data: CosecData | null; updated_at: string };

async function readCompany(slug: string): Promise<CompanyRow> {
  if (!live()) {
    const d = getDemo();
    return { slug: d.slug, name: d.name, uen: d.uen ?? null, fye: d.fye, registered_office: d.registeredOffice ?? null, data: d.data, updated_at: d.version ?? "" };
  }
  const r = await supabaseAdmin().from("cosec_companies").select("slug, name, uen, fye, registered_office, data, updated_at").eq("slug", slug).maybeSingle();
  if (r.error || !r.data) throw new AgmError("Not found.", 404);
  return r.data as CompanyRow;
}

export type AgmLinkView = { company: string; uen?: string; fye: string; fyLabel: string; ways: AgmWay[]; office?: string; senderId?: string; answer?: { way: AgmWay; date?: string; time?: string; venue?: string; link?: string } };

/** For the page behind the link: the company, the year and the ways offered (and the answer, if one was given). */
export async function agmLinkView(token: unknown): Promise<AgmLinkView> {
  const l = await linkOf(token);
  const c = await readCompany(l.slug);
  const a = (c.data?.agmPlans ?? []).find((p) => p.fye === l.fye)?.answer;
  return {
    company: c.name,
    uen: c.uen ?? undefined,
    fye: l.fye,
    fyLabel: longDay(l.fye),
    ways: l.ways.filter(isWay),
    office: c.registered_office ?? undefined,
    senderId: c.data?.senderId,
    answer: a ? { way: a.way, date: a.date, time: a.time, venue: a.venue, link: a.link } : undefined,
  };
}

export async function agmAllowed(token: string): Promise<boolean> {
  try {
    await linkOf(token);
    return true;
  } catch {
    return false;
  }
}

/** The answer from the page: checked, written to the file with a line in its history, and the team told in Slack. */
export async function submitAgmAnswer(raw: { t?: unknown; way?: unknown; venue?: unknown; date?: unknown; time?: unknown; link?: unknown }): Promise<string> {
  const l = await linkOf(raw.t);
  const today = todaySg();
  const checked = checkAnswer(raw, l.ways.filter(isWay), today);
  if (!checked.ok) throw new AgmError(checked.error);
  const answer = { ...checked.answer, on: today, by: "client" };

  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await readCompany(l.slug);
    const company: CosecCompany = { slug: row.slug, name: row.name, fye: row.fye, data: row.data ?? {}, version: row.updated_at };
    const was = planOf(company, l.fye)?.answer;
    const line = `AGM – FY${l.fye.slice(0, 4)}: ${was ? "the client changed their answer to" : "the client chose"} ${answerLine(answer)}`;
    const next = withPlan(company, l.fye, (p) => ({ ...p, answer }));
    const data: CosecData = { ...next.data, history: [...(next.data.history ?? []), { date: today, text: line, by: "Client" }] };
    if (!live()) {
      setDemo({ ...getDemo(), data });
      demoLinks().set(l.token_hash, { ...l, answered_at: new Date().toISOString() });
      return line;
    }
    const db = supabaseAdmin();
    const up = await db.from("cosec_companies").update({ data }).eq("slug", l.slug).eq("updated_at", row.updated_at).select("slug");
    if (up.error) throw new AgmError("Could not save your answer. Please try again.", 503);
    if (!up.data?.length) continue; /* the file changed in between: read it again */
    await db.from("cosec_agm_links").update({ answered_at: new Date().toISOString() }).eq("token_hash", l.token_hash);
    await teamNotice(`🗓️ ${row.name}: ${line}`, cosecChannel()).catch(() => false);
    return line;
  }
  throw new AgmError("Could not save your answer. Please try again.", 409);
}

/* ── The email as a draft file (.eml) for Outlook ───────────────────── */

const b64 = (s: string) => (Buffer.from(s, "utf8").toString("base64").match(/.{1,76}/g) ?? []).join("\r\n");
const word = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);

/** An unsent draft (X-Unsent) from the sender profile's mailbox (0433: was fixed to one firm): base64 parts and
 *  CRLF line ends, which Outlook opens cleanly. */
export function agmEml(o: { to: string; subject: string; html: string; text: string }, sender: Pick<SenderProfile, "brand" | "fromAddress" | "cc" | "replyTo"> = SITE_SENDER): string {
  const boundary = `fd-${randomBytes(12).toString("hex")}`;
  const name = sender.brand.replace(/["\\\r\n]/g, "");
  return [
    `From: ${word(`"${name}"`)} <${sender.fromAddress}>`,
    `To: ${o.to}`,
    ...(sender.cc.length ? [`Cc: ${sender.cc.join(", ")}`] : []),
    ...(sender.replyTo ? [`Reply-To: ${sender.replyTo}`] : []),
    `Subject: ${word(o.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    "X-Unsent: 1",
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(o.text),
    `--${boundary}`,
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(o.html),
    `--${boundary}--`,
    "",
  ].join("\r\n");
}
