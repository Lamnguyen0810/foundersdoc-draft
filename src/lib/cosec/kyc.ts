import "server-only";
import { randomUUID } from "node:crypto";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { KYC_MAX, isKycKind, kycName, kycPath, type KycKind } from "./kyc-core";

/**
 * 0412: the locked KYC section (supabase/174). Founders Doc admins see how many KYC files a client has;
 * only those named in cosec_kyc_access can list, add, open or delete them, and every one of those is logged.
 * A client's own login never reaches any of it. Everything goes through the server's secret key.
 */

const BUCKET = "cosec-kyc";
export class KycError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export type KycFile = { id: string; name: string; kind: KycKind; person: string | null; size: number | null; addedBy: string | null; addedAt: string };
export type KycLog = { at: string; userEmail: string | null; action: "add" | "view" | "delete"; fileName: string | null };
export type KycView = { ready: boolean; access: boolean; count: number; files?: KycFile[]; log?: KycLog[] };

const SETUP = "The KYC section is being set up (run supabase/174_cosec_kyc.sql).";

async function who(): Promise<{ id: string; email: string; access: boolean } | null> {
  const user = await getUser();
  if (!user || !(await isAdmin())) return null;
  const r = await supabaseAdmin().from("cosec_kyc_access").select("user_id").eq("user_id", user.id).maybeSingle();
  if (r.error) throw new KycError(/cosec_kyc_access/.test(r.error.message) ? SETUP : r.error.message, 503);
  return { id: user.id, email: (user.email ?? "").toLowerCase(), access: !!r.data };
}

async function companyId(slug: string): Promise<string> {
  const r = await supabaseAdmin().from("cosec_companies").select("id").eq("slug", slug).maybeSingle();
  if (r.error || !r.data) throw new KycError("That client could not be found.", 404);
  return (r.data as { id: string }).id;
}

async function log(company: string, kycId: string | null, fileName: string | null, email: string, action: KycLog["action"]) {
  await supabaseAdmin().from("cosec_kyc_log").insert({ company_id: company, kyc_id: kycId, file_name: fileName, user_email: email, action });
}

/** what the team member sees: the count always; the files and the log only with the special access */
export async function kycView(slug: string): Promise<KycView> {
  if (!isAdminClientConfigured()) return { ready: false, access: false, count: 0 };
  const me = await who();
  if (!me) throw new KycError("Not found.", 404);
  const company = await companyId(slug);
  const db = supabaseAdmin();
  const c = await db.from("cosec_kyc").select("id", { count: "exact", head: true }).eq("company_id", company);
  if (c.error) throw new KycError(/cosec_kyc/.test(c.error.message) ? SETUP : c.error.message, 503);
  if (!me.access) return { ready: true, access: false, count: c.count ?? 0 };
  const [f, l] = await Promise.all([
    db.from("cosec_kyc").select("id, name, kind, person, size, added_by, added_at").eq("company_id", company).order("added_at", { ascending: false }),
    db.from("cosec_kyc_log").select("at, user_email, action, file_name").eq("company_id", company).order("at", { ascending: false }).limit(50),
  ]);
  type FRow = { id: string; name: string; kind: KycKind; person: string | null; size: number | null; added_by: string | null; added_at: string };
  type LRow = { at: string; user_email: string | null; action: KycLog["action"]; file_name: string | null };
  return {
    ready: true,
    access: true,
    count: c.count ?? 0,
    files: ((f.data ?? []) as FRow[]).map((x) => ({ id: x.id, name: x.name, kind: x.kind, person: x.person, size: x.size, addedBy: x.added_by, addedAt: x.added_at })),
    log: ((l.data ?? []) as LRow[]).map((x) => ({ at: x.at, userEmail: x.user_email, action: x.action, fileName: x.file_name })),
  };
}

async function withAccess(slug: string) {
  const me = await who();
  if (!me) throw new KycError("Not found.", 404);
  if (!me.access) throw new KycError("Only people with KYC access can do this. Ask Founders Doc for access.", 403);
  return { me, company: await companyId(slug) };
}

/** step 1 of adding a file: a signed address to upload it straight to the private bucket */
export async function kycStart(slug: string, raw: { name?: unknown; size?: unknown }) {
  const { company } = await withAccess(slug);
  const size = Number(raw.size);
  if (!Number.isFinite(size) || size <= 0 || size > KYC_MAX) throw new KycError("Each file can be up to 25 MB.");
  const name = kycName(String(raw.name ?? ""));
  const path = kycPath(company, randomUUID(), name);
  const up = await supabaseAdmin().storage.from(BUCKET).createSignedUploadUrl(path);
  if (up.error || !up.data?.signedUrl) throw new KycError(/bucket/i.test(up.error?.message ?? "") ? SETUP : "Could not get ready for the upload. Please try again.", 503);
  return { path, name, uploadUrl: up.data.signedUrl };
}

/** step 2: the file is in storage, so it is listed (and logged) */
export async function kycFinish(slug: string, raw: { path?: unknown; name?: unknown; kind?: unknown; person?: unknown; size?: unknown }) {
  const { me, company } = await withAccess(slug);
  const path = String(raw.path ?? "");
  if (!path.startsWith(`${company}/`) || path.includes("..")) throw new KycError("Bad file.");
  const folder = path.slice(0, path.lastIndexOf("/"));
  const file = path.slice(path.lastIndexOf("/") + 1);
  const found = await supabaseAdmin().storage.from(BUCKET).list(folder, { search: file, limit: 1 });
  if (found.error || !found.data?.some((o) => o.name === file)) throw new KycError("The file did not arrive. Please try again.");
  const name = kycName(String(raw.name ?? ""));
  const kind: KycKind = isKycKind(raw.kind) ? raw.kind : "other";
  const person = typeof raw.person === "string" && raw.person.trim() ? kycName(raw.person).slice(0, 160) : null;
  const ins = await supabaseAdmin()
    .from("cosec_kyc")
    .insert({ company_id: company, name, kind, person, path, size: Number(raw.size) || null, added_by: me.email })
    .select("id")
    .single();
  if (ins.error) throw new KycError(ins.error.message, 500);
  await log(company, (ins.data as { id: string }).id, name, me.email, "add");
  return { id: (ins.data as { id: string }).id };
}

/** a link that works for one minute; the opening is logged first */
export async function kycOpen(slug: string, id: unknown) {
  const { me, company } = await withAccess(slug);
  const r = await supabaseAdmin().from("cosec_kyc").select("id, name, path").eq("id", String(id)).eq("company_id", company).maybeSingle();
  const row = r.data as { id: string; name: string; path: string } | null;
  if (!row) throw new KycError("That file could not be found.", 404);
  await log(company, row.id, row.name, me.email, "view");
  const s = await supabaseAdmin().storage.from(BUCKET).createSignedUrl(row.path, 60);
  if (s.error || !s.data?.signedUrl) throw new KycError("That file could not be opened.", 404);
  return { url: s.data.signedUrl };
}

export async function kycDelete(slug: string, id: unknown) {
  const { me, company } = await withAccess(slug);
  const r = await supabaseAdmin().from("cosec_kyc").select("id, name, path").eq("id", String(id)).eq("company_id", company).maybeSingle();
  const row = r.data as { id: string; name: string; path: string } | null;
  if (!row) throw new KycError("That file could not be found.", 404);
  await supabaseAdmin().storage.from(BUCKET).remove([row.path]);
  await supabaseAdmin().from("cosec_kyc").delete().eq("id", row.id);
  await log(company, row.id, row.name, me.email, "delete");
  return { ok: true };
}
