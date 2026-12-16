import "server-only";
import { randomUUID } from "node:crypto";
import { msConfig } from "@/lib/onpoint/mailbox";
import { seal, sign, unseal, verify } from "@/lib/onpoint/seal";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { CHUNK, SIMPLE_MAX, chunks, tempName } from "./word-exact-core";

/**
 * 0405 v2: an EXACT PDF of a Word file, made by Microsoft 365 (Word's own engine): fonts, spacing,
 * logos, headers and footers come out as in Word.
 *
 * Our Microsoft account is run by GoDaddy and nobody at Founders Doc is a Global Administrator, so an
 * app that works on its own (application permission) can't be approved. Instead one Founders Doc
 * account signs in once at /admin/sign/word (as the Outlook calendar does for FD Booking), with the
 * Microsoft app OnPoint already uses. The only file permission is Files.ReadWrite.AppFolder: the
 * app sees ONE private folder in that account's OneDrive (Apps/<app name>) and nothing else.
 *
 * Each .docx is uploaded there under a random name, fetched back as a PDF, then deleted permanently.
 * Nothing is kept. Not connected, or any failure: the caller uses the in-house converter instead.
 *
 * One-time set-up in Microsoft Entra (the same app): add the redirect address
 * https://foundersdoc.com/api/fd-sign/word-ms/callback and the delegated permission
 * Files.ReadWrite.AppFolder. Then run supabase/167_fd_sign_word_ms.sql and press Connect.
 */

const AUTH = "https://login.microsoftonline.com/organizations";
const GRAPH = "https://graph.microsoft.com/v1.0";
const SCOPES = "offline_access openid profile email https://graph.microsoft.com/User.Read https://graph.microsoft.com/Files.ReadWrite.AppFolder";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const wordMsRedirect = (origin: string) => `${origin}/api/fd-sign/word-ms/callback`;
export const wordMsReady = () => Boolean(msConfig()) && isAdminClientConfigured();

type Row = { account: string | null; token_enc: string | null; error: string | null; updated_at?: string };
export type WordMsStatus = { ready: boolean; table: boolean; account: string | null; connected: boolean; error: string | null };

async function row(): Promise<Row | null> {
  const r = await supabaseAdmin().from("sign_word_ms").select("account, token_enc, error, updated_at").eq("id", 1).maybeSingle();
  if (r.error) throw new Error(r.error.message);
  return (r.data as Row | null) ?? null;
}
async function save(p: Partial<Row>) {
  const r = await supabaseAdmin().from("sign_word_ms").upsert({ id: 1, ...p, updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
}

export async function wordMsStatus(): Promise<WordMsStatus> {
  if (!wordMsReady()) return { ready: false, table: false, account: null, connected: false, error: null };
  try {
    const r = await row();
    return { ready: true, table: true, account: r?.account ?? null, connected: Boolean(r?.token_enc), error: r?.error ?? null };
  } catch {
    return { ready: true, table: false, account: null, connected: false, error: null };
  }
}

type Tok = { access_token?: string; refresh_token?: string; error?: string; error_description?: string };
async function tokenCall(body: Record<string, string>): Promise<Tok> {
  const res = await fetch(`${AUTH}/oauth2/v2.0/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), signal: AbortSignal.timeout(15_000) });
  return (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as Tok;
}

/** where the admin signs in; the state ties the answer to this browser (a nonce cookie) */
export function wordMsConnectUrl(origin: string, nonce: string): string {
  const c = msConfig();
  if (!c) throw new Error("Microsoft is not set up (ONPOINT_MS_CLIENT_ID, ONPOINT_MS_CLIENT_SECRET, ONPOINT_TOKEN_KEY).");
  const state = sign({ k: "sign-word-ms", n: nonce, x: Date.now() + 20 * 60_000 }, c.key);
  const q = new URLSearchParams({ client_id: c.clientId, response_type: "code", redirect_uri: wordMsRedirect(origin), response_mode: "query", scope: SCOPES, state, prompt: "select_account" });
  return `${AUTH}/oauth2/v2.0/authorize?${q}`;
}

export async function wordMsFinish(code: string, state: string, nonce: string, origin: string): Promise<string> {
  const c = msConfig();
  if (!c) throw new Error("Microsoft is not set up.");
  const s = verify<{ k: string; n: string }>(state, c.key);
  if (!s || s.k !== "sign-word-ms" || !nonce || s.n !== nonce) throw new Error("This sign-in link has expired. Please press Connect again.");
  const tok = await tokenCall({ client_id: c.clientId, client_secret: c.clientSecret, grant_type: "authorization_code", code, redirect_uri: wordMsRedirect(origin), scope: SCOPES });
  if (!tok.access_token || !tok.refresh_token) throw new Error(`Microsoft did not finish the sign-in (${tok.error ?? "no token"}).`);
  const me = (await fetch(`${GRAPH}/me?$select=mail,userPrincipalName`, { headers: { Authorization: `Bearer ${tok.access_token}` } }).then((r) => r.json()).catch(() => ({}))) as { mail?: string; userPrincipalName?: string };
  const account = (me.mail || me.userPrincipalName || "").toLowerCase();
  await save({ account: account || "connected", token_enc: seal(tok.refresh_token, c.key), error: null });
  return account;
}

export async function wordMsDisconnect() {
  await save({ account: null, token_enc: null, error: null });
}

async function access(): Promise<string | null> {
  const c = msConfig();
  if (!c || !isAdminClientConfigured()) return null;
  const r = await row().catch(() => null);
  if (!r?.token_enc) return null;
  const refresh = unseal(r.token_enc, c.key);
  if (!refresh) {
    await save({ error: "The Microsoft connection can no longer be read. Please connect again." }).catch(() => {});
    return null;
  }
  const tok = await tokenCall({ client_id: c.clientId, client_secret: c.clientSecret, grant_type: "refresh_token", refresh_token: refresh, scope: SCOPES });
  if (!tok.access_token) {
    await save({ error: `Microsoft stopped answering (${tok.error ?? "no token"}). Please connect again.` }).catch(() => {});
    return null;
  }
  if (tok.refresh_token && tok.refresh_token !== refresh) await save({ token_enc: seal(tok.refresh_token, c.key), error: null }).catch(() => {});
  else if (r.error) await save({ error: null }).catch(() => {});
  return tok.access_token;
}

/** Microsoft's own words when a call fails (code and message), for the admin page */
async function why(r: Response): Promise<string> {
  const t = await r.text().catch(() => "");
  try {
    const e = (JSON.parse(t) as { error?: { code?: string; message?: string } }).error;
    return [r.status, e?.code, e?.message?.slice(0, 160)].filter(Boolean).join(" ");
  } catch {
    return `${r.status} ${t.slice(0, 120)}`.trim();
  }
}

/** 0405 v3: the app folder's id. Opening it is what creates it; on work accounts files then go in by
    that id (Microsoft refused the path form "special/approot:/name:" with 403 notAllowed). */
async function appFolder(auth: string): Promise<string> {
  const r = await fetch(`${GRAPH}/me/drive/special/approot?$select=id`, { headers: { authorization: auth }, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`app folder ${await why(r)}`);
  const j = (await r.json().catch(() => ({}))) as { id?: string };
  if (!j.id) throw new Error("app folder: no id");
  return j.id;
}

async function upload(auth: string, bytes: Uint8Array): Promise<string> {
  const folder = await appFolder(auth);
  const base = `${GRAPH}/me/drive/items/${encodeURIComponent(folder)}:/${tempName(randomUUID())}:`;
  if (bytes.length <= SIMPLE_MAX) {
    const r = await fetch(`${base}/content`, { method: "PUT", headers: { authorization: auth, "content-type": DOCX }, body: Buffer.from(bytes), signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`upload ${await why(r)}`);
    const j = (await r.json().catch(() => ({}))) as { id?: string };
    if (!j.id) throw new Error("upload: no item id");
    return j.id;
  }
  const s = await fetch(`${base}/createUploadSession`, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "fail" } }), signal: AbortSignal.timeout(10_000) });
  if (!s.ok) throw new Error(`upload session ${await why(s)}`);
  const sj = (await s.json().catch(() => ({}))) as { uploadUrl?: string };
  if (!sj.uploadUrl) throw new Error("upload session: no address");
  let id = "";
  for (const [a, b] of chunks(bytes.length, CHUNK)) {
    /* the upload URL carries its own authorisation: no token header on these */
    const r = await fetch(sj.uploadUrl, { method: "PUT", headers: { "content-length": String(b - a), "content-range": `bytes ${a}-${b - 1}/${bytes.length}` }, body: Buffer.from(bytes.subarray(a, b)), signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`upload chunk ${await why(r)}`);
    if (r.status === 200 || r.status === 201) id = ((await r.json().catch(() => ({}))) as { id?: string }).id ?? id;
  }
  if (!id) throw new Error("upload: no item id");
  return id;
}

async function remove(auth: string, id: string) {
  const item = `${GRAPH}/me/drive/items/${encodeURIComponent(id)}`;
  const p = await fetch(`${item}/permanentDelete`, { method: "POST", headers: { authorization: auth }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (p?.ok) return;
  /* permanentDelete refused: at least take it out of the folder (OneDrive's recycle bin empties itself) */
  const d = await fetch(item, { method: "DELETE", headers: { authorization: auth }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!d?.ok) console.error("[fd-sign] exact Word: could not delete the uploaded copy", p?.status, d?.status);
}

/** The PDF, or null when not connected. Throws on failure (the caller falls back). */
export async function wordToPdfExact(bytes: Uint8Array): Promise<Uint8Array | null> {
  const token = await access();
  if (!token) return null;
  const auth = `Bearer ${token}`;
  const id = await upload(auth, bytes);
  try {
    const r = await fetch(`${GRAPH}/me/drive/items/${encodeURIComponent(id)}/content?format=pdf`, { headers: { authorization: auth }, redirect: "follow", signal: AbortSignal.timeout(25_000) });
    if (!r.ok) throw new Error(`convert ${await why(r)}`);
    const pdf = new Uint8Array(await r.arrayBuffer());
    if (String.fromCharCode(...pdf.slice(0, 5)) !== "%PDF-") throw new Error("convert: not a PDF");
    return pdf;
  } finally {
    await remove(auth, id);
  }
}

/** for the admin page's "Test" button: a short message, saved as the last error when it fails */
export async function wordMsTest(sample: Uint8Array): Promise<string> {
  const t0 = Date.now();
  try {
    const pdf = await wordToPdfExact(sample);
    if (!pdf) return "Not connected yet.";
    await save({ error: null }).catch(() => {});
    return `ok:${Math.max(1, Math.round(pdf.length / 1024))} KB PDF in ${((Date.now() - t0) / 1000).toFixed(1)} s`;
  } catch (e) {
    const m = `The test conversion failed (${e instanceof Error ? e.message : "unknown"}).`;
    await save({ error: m }).catch(() => {});
    return m;
  }
}
