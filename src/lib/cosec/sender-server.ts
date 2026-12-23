import "server-only";
import { randomUUID } from "node:crypto";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { okSecret, seal, sign, unseal, verify } from "@/lib/onpoint/seal";
import { teamNotice } from "@/lib/sign/slack";
import { cosecChannel } from "./access";
import { agmEmail } from "./agm-method";
import { agmLinkHash, createAgmLink, revokeAgmLink } from "./agm-method-server";
import { SITE_SENDER, canApprove, checkSender, outboxRights, previewBanner, sendReady, senderOf, type OutboxItem, type SenderProfile } from "./sender";
import type { AgmWay, CosecCompany } from "./types";

/**
 * 0433: sending Cosec emails from the dashboard, after approval, from the sender profile's own mailbox.
 *
 *   1. Someone on the team presses "Send for approval". The email is kept in public.cosec_outbox (supabase/193)
 *      and a preview goes to the profile's preview addresses (its buttons open the dashboard, not the client's
 *      page), with a notice in Slack. Nothing reaches the client.
 *   2. One of the profile's approvers presses "Approve and send": it is sent with Microsoft Graph from the
 *      connected mailbox, so it is in that mailbox's Sent items and replies come back to it (or to reply-to).
 *      The person who asked, or an approver, may cancel instead, which also switches the client's link off.
 *
 * The mailbox is connected once on the Sending email page: whoever holds that mailbox signs in to Microsoft
 * themselves (password and MFA stay with Microsoft) and must sign in as the profile's own address. Only the
 * refresh token is kept, encrypted with COSEC_TOKEN_KEY.
 *
 * Vercel settings: COSEC_TOKEN_KEY (32+ random characters), and the Microsoft app: COSEC_MS_CLIENT_ID and
 * COSEC_MS_CLIENT_SECRET, or else OnPoint's (ONPOINT_MS_CLIENT_ID / ONPOINT_MS_CLIENT_SECRET), with the redirect
 * <site>/api/cosec/senders/callback added to the app in Microsoft Entra. Without them nothing is sent and the
 * team downloads the draft as before.
 *
 * With no database (local preview), profiles and sends are kept in memory and nothing is really sent.
 */

export class SendError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const AUTH = "https://login.microsoftonline.com/organizations";
const SCOPES = "offline_access openid profile email https://graph.microsoft.com/Mail.Send https://graph.microsoft.com/User.Read";
const SETUP = "Sending is being set up (run supabase/193_cosec_senders.sql).";
const live = () => isSupabaseConfigured();
const db = () => supabaseAdmin();

type Ms = { clientId: string; clientSecret: string; key: string };
export function msConfig(): Ms | null {
  const clientId = (process.env.COSEC_MS_CLIENT_ID || process.env.ONPOINT_MS_CLIENT_ID || "").trim();
  const clientSecret = (process.env.COSEC_MS_CLIENT_SECRET || process.env.ONPOINT_MS_CLIENT_SECRET || "").trim();
  const key = (process.env.COSEC_TOKEN_KEY ?? "").trim();
  return clientId && clientSecret && okSecret(key) ? { clientId, clientSecret, key } : null;
}
const need = () => {
  const c = msConfig();
  if (!c) throw new SendError("Sending from the dashboard is not switched on yet on the server.", 503);
  return c;
};
export const redirectUri = (origin: string) => `${origin}/api/cosec/senders/callback`;

/* ── Profiles ───────────────────────────────────────────────────────── */

type SenderRow = {
  id: string;
  brand: string;
  tag: string;
  badge: string;
  sign_off: string;
  website: string | null;
  logo_url: string | null;
  button_url: string | null;
  from_address: string;
  reply_to: string | null;
  cc: string[] | null;
  preview_to: string[] | null;
  approvers: string[] | null;
  mail_provider: string | null;
  mail_address: string | null;
  mail_token_enc: string | null;
  mail_connected_at: string | null;
  mail_error: string | null;
};
const COLS = "id, brand, tag, badge, sign_off, website, logo_url, button_url, from_address, reply_to, cc, preview_to, approvers, mail_provider, mail_address, mail_token_enc, mail_connected_at, mail_error";

const fromRow = (r: SenderRow): SenderProfile => ({
  id: r.id,
  brand: r.brand,
  tag: r.tag,
  badge: r.badge,
  signOff: r.sign_off,
  website: r.website ?? undefined,
  logoUrl: r.logo_url ?? undefined,
  buttonUrl: r.button_url ?? undefined,
  fromAddress: r.from_address,
  replyTo: r.reply_to ?? undefined,
  cc: r.cc ?? [],
  previewTo: r.preview_to ?? [],
  approvers: r.approvers ?? [],
  mail: r.mail_provider === "microsoft" && r.mail_token_enc && r.mail_address ? { provider: "microsoft", address: r.mail_address, connectedAt: r.mail_connected_at ?? "", error: r.mail_error } : null,
});

type Mem = { senders: Map<string, SenderProfile>; outbox: Map<string, OutboxItem & { html: string; text: string; linkHash: string }> };
const g = globalThis as unknown as { __cosecSend?: Mem };
/* local preview: one profile, "connected", which the preview login (preview@example.com) may approve */
const mem = (): Mem =>
  (g.__cosecSend ??= {
    senders: new Map([[SITE_SENDER.id, { ...SITE_SENDER, approvers: ["preview@example.com"], mail: { provider: "microsoft", address: SITE_SENDER.fromAddress, connectedAt: new Date().toISOString() } }]]),
    outbox: new Map(),
  });

export type Senders = { senders: SenderProfile[]; setUp: boolean; microsoft: boolean };

/** Every profile (status only, never a token). setUp is false until supabase/193 has been run. */
export async function listSenders(): Promise<Senders> {
  if (!live()) return { senders: [...mem().senders.values()], setUp: true, microsoft: true };
  if (!isAdminClientConfigured()) return { senders: [SITE_SENDER], setUp: false, microsoft: !!msConfig() };
  const r = await db().from("cosec_senders").select(COLS).order("created_at");
  if (r.error) return { senders: [SITE_SENDER], setUp: false, microsoft: !!msConfig() };
  const senders = (r.data as SenderRow[]).map(fromRow);
  return { senders: senders.length ? senders : [SITE_SENDER], setUp: true, microsoft: !!msConfig() };
}

async function getSender(id: string): Promise<SenderProfile | null> {
  return (await listSenders()).senders.find((s) => s.id === id) ?? null;
}

/**
 * Save a profile. Once a profile has approvers, only one of them may change it (so no one can add themselves
 * as an approver or point the emails elsewhere). Changing the mailbox address disconnects the old mailbox.
 */
export async function saveSender(raw: unknown, by: string): Promise<SenderProfile> {
  const checked = checkSender(raw);
  if (!checked.ok) throw new SendError(checked.error);
  const s = checked.sender;
  const { senders, setUp } = await listSenders();
  if (!setUp) throw new SendError(SETUP, 503);
  const was = senders.find((x) => x.id === s.id && x !== SITE_SENDER) ?? null;
  if (was?.approvers.length && !canApprove(was, by)) throw new SendError("Only someone who may approve this profile's emails can change it.", 403);
  if (!was?.approvers.length && s.approvers.length && !s.approvers.includes(by.toLowerCase())) {
    throw new SendError("Add your own login to “Who may approve”, or ask one of the people you are adding to save it.", 403);
  }
  const moved = !!was && was.fromAddress !== s.fromAddress;
  if (!live()) {
    const next = { ...s, mail: moved ? null : (was?.mail ?? null) };
    mem().senders.set(s.id, next);
    return next;
  }
  const row = {
    id: s.id,
    brand: s.brand,
    tag: s.tag,
    badge: s.badge,
    sign_off: s.signOff,
    website: s.website ?? null,
    logo_url: s.logoUrl ?? null,
    button_url: s.buttonUrl ?? null,
    from_address: s.fromAddress,
    reply_to: s.replyTo ?? null,
    cc: s.cc,
    preview_to: s.previewTo,
    approvers: s.approvers,
    updated_by: by.slice(0, 200),
    updated_at: new Date().toISOString(),
    ...(moved ? { mail_provider: null, mail_address: null, mail_token_enc: null, mail_connected_at: null, mail_error: null } : {}),
  };
  const r = await db().from("cosec_senders").upsert(row, { onConflict: "id" }).select(COLS).single();
  if (r.error || !r.data) throw new SendError("Could not save the profile. Please try again.", 500);
  return fromRow(r.data as SenderRow);
}

/* ── Connecting the mailbox (Microsoft 365) ─────────────────────────── */

/** Where the mailbox's holder signs in. The state ties the answer to this profile and this browser (nonce). */
export async function connectUrl(senderId: string, nonce: string, origin: string, by: string): Promise<string> {
  const c = need();
  const s = await getSender(senderId);
  if (!s || s === SITE_SENDER) throw new SendError("Save the profile first.", 404);
  if (s.approvers.length && !canApprove(s, by)) throw new SendError("Only someone who may approve this profile's emails can connect its mailbox.", 403);
  const state = sign({ k: "cosec-mail", s: s.id, e: s.fromAddress, n: nonce, x: Date.now() + 20 * 60_000 }, c.key);
  const q = new URLSearchParams({ client_id: c.clientId, response_type: "code", redirect_uri: redirectUri(origin), response_mode: "query", scope: SCOPES, state, prompt: "select_account", login_hint: s.fromAddress });
  return `${AUTH}/oauth2/v2.0/authorize?${q}`;
}

type TokenAnswer = { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
async function tokenCall(body: Record<string, string>): Promise<TokenAnswer> {
  const res = await fetch(`${AUTH}/oauth2/v2.0/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), signal: AbortSignal.timeout(15_000) });
  return (await res.json().catch(() => ({ error: `http_${res.status}` }))) as TokenAnswer;
}

/** Finish the sign-in: it must be the profile's own mailbox; then the token is kept, encrypted. */
export async function finishConnect(state: string | null, nonce: string | undefined, code: string | null, origin: string): Promise<string> {
  const c = need();
  const p = verify<{ k: string; s: string; e: string; n: string }>(state, c.key);
  if (!p || p.k !== "cosec-mail" || !nonce || p.n !== nonce || !code) throw new SendError("The sign-in could not be finished. Please start again from the Sending email page.");
  const tok = await tokenCall({ client_id: c.clientId, client_secret: c.clientSecret, grant_type: "authorization_code", code, redirect_uri: redirectUri(origin), scope: SCOPES });
  if (!tok.access_token || !tok.refresh_token) throw new SendError(`Microsoft did not finish the sign-in (${tok.error ?? "no token"}). Please try again.`, 502);
  const me = await fetch("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", { headers: { Authorization: `Bearer ${tok.access_token}` }, signal: AbortSignal.timeout(15_000) });
  const who = (await me.json().catch(() => ({}))) as { mail?: string | null; userPrincipalName?: string | null };
  const addrs = [who.mail, who.userPrincipalName].map((a) => (a ?? "").trim().toLowerCase()).filter(Boolean);
  if (!addrs.includes(p.e)) throw new SendError(`This profile sends from ${p.e}, but the sign-in was ${addrs[0] ?? "another account"}. Please sign in as ${p.e}.`, 403);
  const r = await db()
    .from("cosec_senders")
    .update({ mail_provider: "microsoft", mail_address: p.e, mail_token_enc: seal(tok.refresh_token, c.key), mail_connected_at: new Date().toISOString(), mail_error: null })
    .eq("id", p.s)
    .eq("from_address", p.e);
  if (r.error) throw new SendError("Could not keep the connection. Please try again.", 500);
  cache.delete(p.s);
  return p.e;
}

export async function disconnectSender(senderId: string, by: string): Promise<void> {
  const s = await getSender(senderId);
  if (!s) throw new SendError("That profile could not be found.", 404);
  if (s.approvers.length && !canApprove(s, by)) throw new SendError("Only someone who may approve this profile's emails can disconnect its mailbox.", 403);
  cache.delete(senderId);
  if (!live()) return void mem().senders.set(senderId, { ...s, mail: null });
  const r = await db().from("cosec_senders").update({ mail_provider: null, mail_address: null, mail_token_enc: null, mail_connected_at: null, mail_error: null }).eq("id", senderId);
  if (r.error) throw new SendError("Could not disconnect. Please try again.", 500);
}

const cache = new Map<string, { token: string; until: number }>();

async function accessToken(senderId: string): Promise<string> {
  const hit = cache.get(senderId);
  if (hit && hit.until > Date.now() + 60_000) return hit.token;
  const c = need();
  const r = await db().from("cosec_senders").select("mail_token_enc").eq("id", senderId).maybeSingle();
  const enc = (r.data as { mail_token_enc?: string | null } | null)?.mail_token_enc;
  const refresh = enc ? unseal(enc, c.key) : null;
  if (!refresh) throw new SendError("The mailbox is not connected (Sending email page).", 409);
  const tok = await tokenCall({ client_id: c.clientId, client_secret: c.clientSecret, grant_type: "refresh_token", refresh_token: refresh, scope: SCOPES });
  if (!tok.access_token) {
    const why = tok.error === "invalid_grant" ? "The mailbox connection has expired or was switched off: connect it again on the Sending email page." : `Microsoft refused the mailbox (${tok.error ?? "unknown"}).`;
    await db().from("cosec_senders").update({ mail_error: why }).eq("id", senderId);
    throw new SendError(why, 409);
  }
  if (tok.refresh_token && tok.refresh_token !== refresh) await db().from("cosec_senders").update({ mail_token_enc: seal(tok.refresh_token, c.key), mail_error: null }).eq("id", senderId);
  cache.set(senderId, { token: tok.access_token, until: Date.now() + (tok.expires_in ?? 3000) * 1000 });
  return tok.access_token;
}

type Mail = { to: string[]; cc?: string[]; replyTo?: string; subject: string; html: string };
const people = (list: string[]) => list.map((address) => ({ emailAddress: { address } }));

async function sendAs(s: SenderProfile, m: Mail): Promise<void> {
  if (!live()) return; /* local preview: nothing is really sent */
  const token = await accessToken(s.id);
  const res = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        subject: m.subject,
        body: { contentType: "HTML", content: m.html },
        toRecipients: people(m.to),
        ccRecipients: people(m.cc ?? []),
        ...(m.replyTo ? { replyTo: people([m.replyTo]) } : {}),
      },
      saveToSentItems: true,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 202) return;
  if (res.status === 401) cache.delete(s.id);
  const j = (await res.json().catch(() => ({}))) as { error?: { code?: string } };
  throw new SendError(`Microsoft did not send it (${j.error?.code ?? res.status}).`, 502);
}

/* ── Sends waiting for approval ─────────────────────────────────────── */

type OutRow = {
  id: string;
  sender_id: string;
  slug: string;
  kind: "agm-method";
  fye: string;
  to_addr: string[];
  cc: string[];
  reply_to: string | null;
  subject: string;
  html: string;
  status: OutboxItem["status"];
  link_hash: string | null;
  requested_by: string;
  requested_at: string;
  decided_by: string | null;
  decided_at: string | null;
  error: string | null;
};
const OUT_COLS = "id, sender_id, slug, kind, fye, to_addr, cc, reply_to, subject, html, status, link_hash, requested_by, requested_at, decided_by, decided_at, error";
const itemOf = (r: OutRow): OutboxItem => ({
  id: r.id,
  senderId: r.sender_id,
  slug: r.slug,
  kind: r.kind,
  fye: r.fye,
  to: r.to_addr,
  cc: r.cc ?? [],
  replyTo: r.reply_to ?? undefined,
  subject: r.subject,
  status: r.status,
  requestedBy: r.requested_by,
  requestedAt: r.requested_at,
  decidedBy: r.decided_by ?? undefined,
  decidedAt: r.decided_at ?? undefined,
  error: r.error ?? undefined,
});

export type OutboxView = OutboxItem & { html: string; rights: { approve: boolean; cancel: boolean } };

/** The sends of a client's year, newest first, with what this person may do with each. */
export async function outboxFor(slug: string, fye: string, login: string): Promise<OutboxView[]> {
  const { senders } = await listSenders();
  const rows: (OutboxItem & { html: string })[] = !live()
    ? [...mem().outbox.values()].filter((o) => o.slug === slug && o.fye === fye)
    : await (async () => {
        const r = await db().from("cosec_outbox").select(OUT_COLS).eq("slug", slug).eq("fye", fye).order("requested_at", { ascending: false }).limit(10);
        if (r.error) return [];
        return (r.data as OutRow[]).map((x) => ({ ...itemOf(x), html: x.html }));
      })();
  return rows
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
    .map((o) => ({ ...o, rights: outboxRights(o, senderOf(senders, o.senderId), login) }));
}

/** Step 1: keep the email, make the client's link, send the approvers a preview, tell the team in Slack. */
export async function requestSend(o: { c: CosecCompany; fye: string; ways: AgmWay[]; to: string[]; by: string; origin: string }): Promise<OutboxItem> {
  const { senders, setUp, microsoft } = await listSenders();
  if (!setUp) throw new SendError(SETUP, 503);
  const s = senderOf(senders, o.c.data.senderId);
  const ready = sendReady(s, microsoft);
  if (!ready.ok) throw new SendError(ready.why, 409);
  const token = await createAgmLink(o.c.slug, o.fye, o.ways, o.by);
  const mail = agmEmail(o.c, o.fye, o.ways, `${o.origin}/cosec/agm/${token}`, s);
  const item: OutboxItem = {
    id: randomUUID(),
    senderId: s.id,
    slug: o.c.slug,
    kind: "agm-method",
    fye: o.fye,
    to: o.to,
    cc: s.cc,
    replyTo: s.replyTo,
    subject: mail.subject,
    status: "pending",
    requestedBy: o.by,
    requestedAt: new Date().toISOString(),
  };
  if (!live()) mem().outbox.set(item.id, { ...item, html: mail.html, text: mail.text, linkHash: agmLinkHash(token) });
  else {
    const r = await db()
      .from("cosec_outbox")
      .insert({ id: item.id, sender_id: s.id, slug: item.slug, kind: item.kind, fye: item.fye, to_addr: item.to, cc: item.cc, reply_to: item.replyTo ?? null, subject: item.subject, html: mail.html, text_body: mail.text, link_hash: agmLinkHash(token), requested_by: o.by.slice(0, 200) });
    if (r.error) {
      await revokeAgmLink(agmLinkHash(token));
      throw new SendError(/cosec_outbox/.test(r.error.message) ? SETUP : "Could not keep the email. Please try again.", 503);
    }
  }
  /* the preview: the client's buttons are swapped for the dashboard, so an approver cannot answer by mistake */
  const approveUrl = `${o.origin}/cosec/${o.c.slug}/generate#agm`;
  const preview = agmEmail(o.c, o.fye, o.ways, approveUrl, s);
  const banner = previewBanner({ to: o.to, requestedBy: o.by, approveUrl });
  const html = preview.html.replace(/<body([^>]*)>/, `<body$1>${banner.html}`).replace(new RegExp(`${approveUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\?way=[a-z]+`, "g"), approveUrl);
  await sendAs(s, { to: s.previewTo, subject: `[For approval] ${mail.subject}`, html }).catch(() => undefined);
  await teamNotice(`✉️ ${o.c.name}: the AGM email to ${o.to.join(", ")} is waiting for approval (asked by ${o.by}).`, cosecChannel()).catch(() => false);
  return item;
}

async function readItem(id: string): Promise<(OutboxItem & { html: string; linkHash: string | null }) | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  if (!live()) return mem().outbox.get(id) ?? null;
  const r = await db().from("cosec_outbox").select(OUT_COLS).eq("id", id).maybeSingle();
  return r.data ? { ...itemOf(r.data as OutRow), html: (r.data as OutRow).html, linkHash: (r.data as OutRow).link_hash } : null;
}

async function decide(id: string, patch: { status: OutboxItem["status"]; decidedBy: string; error?: string }): Promise<boolean> {
  const at = new Date().toISOString();
  if (!live()) {
    const o = mem().outbox.get(id);
    if (!o || o.status !== "pending") return false;
    mem().outbox.set(id, { ...o, status: patch.status, decidedBy: patch.decidedBy, decidedAt: at, error: patch.error });
    return true;
  }
  /* only a send still pending changes, so two approvers pressing at once cannot send it twice */
  const r = await db().from("cosec_outbox").update({ status: patch.status, decided_by: patch.decidedBy.slice(0, 200), decided_at: at, error: patch.error ?? null }).eq("id", id).eq("status", "pending").select("id");
  return !r.error && !!r.data?.length;
}

/** Step 2: an approver sends it, from the profile's mailbox. */
export async function approveSend(id: string, slug: string, by: string, clientName: string): Promise<OutboxItem> {
  const o = await readItem(id);
  if (!o || o.slug !== slug) throw new SendError("That email could not be found.", 404);
  const s = (await getSender(o.senderId)) ?? SITE_SENDER;
  if (!outboxRights(o, s, by).approve) throw new SendError(o.status !== "pending" ? "That email is no longer waiting for approval." : "Only the people set to approve this profile's emails can send it.", 403);
  /* claimed first (pending → sent), so it is sent once even if two approvers press at the same time */
  if (!(await decide(id, { status: "sent", decidedBy: by }))) throw new SendError("That email is no longer waiting for approval.", 409);
  try {
    await sendAs(s, { to: o.to, cc: o.cc, replyTo: o.replyTo, subject: o.subject, html: o.html });
  } catch (e) {
    const why = e instanceof SendError ? e.message : "Microsoft could not be reached.";
    if (live()) await db().from("cosec_outbox").update({ status: "failed", error: why }).eq("id", id);
    else mem().outbox.set(id, { ...mem().outbox.get(id)!, status: "failed", error: why });
    throw new SendError(`${why} Nothing was sent. You can ask again, or download the draft.`, 502);
  }
  await teamNotice(`📨 ${clientName}: the AGM email was sent to ${o.to.join(", ")} (approved by ${by}).`, cosecChannel()).catch(() => false);
  return { ...o, status: "sent", decidedBy: by, decidedAt: new Date().toISOString() };
}

/** Or it is cancelled (by whoever asked, or an approver): the client's link is switched off too. */
export async function cancelSend(id: string, slug: string, by: string): Promise<void> {
  const o = await readItem(id);
  if (!o || o.slug !== slug) throw new SendError("That email could not be found.", 404);
  const s = (await getSender(o.senderId)) ?? SITE_SENDER;
  if (!outboxRights(o, s, by).cancel) throw new SendError(o.status !== "pending" ? "That email is no longer waiting for approval." : "Only the person who asked, or an approver, can cancel it.", 403);
  if (!(await decide(id, { status: "cancelled", decidedBy: by }))) throw new SendError("That email is no longer waiting for approval.", 409);
  if (o.linkHash) await revokeAgmLink(o.linkHash);
}
