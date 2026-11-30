import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { hashToken, isTokenShape, SignError, type Who } from "./service";
import { isHookConfigured, notify } from "./notify";
import type { Envelope, SignCode, SignStore, Signer } from "./store";
import { certificateSubject } from "./esop-subject";
import { signerStep } from "./slack";
import { watchLine } from "./watch";
import { phoneChannels, sendPhoneCode } from "./phone";
import { CHANNEL_TEXT, maskPhone, type CodeChannel } from "./phone-format";

/**
 * Email code before signing (SQL 114). The signer asks for a 6-digit code,
 * it is emailed (same Zap as the invites), they type it in. The browser that
 * confirmed it gets a secret cookie; the signature is only accepted from that
 * browser, within 30 minutes. Only fingerprints are stored.
 *   - a code lasts 10 minutes and allows 5 tries; it can be used once
 *   - a new code at most every 30 seconds, 5 an hour
 */

export const CODE_COOKIE = "fd_sign_s";
const CODE_MINUTES = 10;
const TRIES = 5;
const RESEND_SECONDS = 30;
const SENDS_PER_HOUR = 5;
export const VERIFIED_MINUTES = 30;

const sha = (v: string) => createHash("sha256").update(v).digest("hex");
const codeHash = (tokenHash: string, code: string) => sha(`${tokenHash}:${code}`);
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Codes are needed whenever emails can deliver them (or in the local preview when switched on for testing). */
export function codeRequired(store: SignStore): boolean {
  if (store.kind === "memory") return process.env.SIGN_CODE_PREVIEW === "1";
  return isHookConfigured();
}

/** j***@gmail.com */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 1)}${"*".repeat(Math.max(2, Math.min(user.length - 1, 6)))}@${domain ?? ""}`;
}

const blank = (tokenHash: string): SignCode => ({
  token_hash: tokenHash,
  code_hash: null,
  expires_at: null,
  tries: 0,
  sent_at: null,
  sends: 0,
  window_start: null,
  session_hash: null,
  verified_at: null,
});

async function rowsFor(store: SignStore, token: string) {
  if (!isTokenShape(token)) throw new SignError("This signing link is not valid.", 404);
  const tokenHash = hashToken(token);
  const rows = await store.signersByToken(tokenHash);
  if (!rows.length) throw new SignError("This signing link is not valid.", 404);
  return { tokenHash, rows };
}

/** Where this link's code goes (0222): the sender's choice of WhatsApp / SMS when it's set up, else email. */
async function target(store: SignStore, me: { id: string; email: string }, via?: "email"): Promise<{ channel: CodeChannel; phone: string | null; to: string }> {
  const p = via === "email" ? null : await store.signerPhone(me.id).catch(() => null);
  if (p?.phone && p.channel !== "email" && phoneChannels().includes(p.channel)) return { channel: p.channel, phone: p.phone, to: maskPhone(p.phone) };
  return { channel: "email", phone: null, to: maskEmail(me.email) };
}

/** For the signing page: "We'll send a code by WhatsApp to +65 ****4567". */
export async function codeTarget(store: SignStore, token: string): Promise<{ channel: CodeChannel; to: string }> {
  const { rows } = await rowsFor(store, token);
  const me = rows.find((r) => r.status === "invited") ?? rows[0];
  const t = await target(store, me);
  return { channel: t.channel, to: t.to };
}

/** Send a new code: by the signer's channel (WhatsApp / SMS, 0222) or email; via "email" = the signer asked for email instead.
 *  In the local preview the code is returned so it can be tested without sending. */
export async function sendCode(store: SignStore, token: string, origin: string, who: Who, via?: "email"): Promise<{ to: string; channel: CodeChannel; fellBack?: boolean; devCode?: string }> {
  const { tokenHash, rows } = await rowsFor(store, token);
  const open: Signer[] = [];
  for (const r of rows) if (r.status === "invited" && (await store.envelope(r.envelope_id))?.status === "sent") open.push(r);
  if (!open.length) throw new SignError("There is nothing left to sign on this link.", 409);
  const now = Date.now();
  const row = (await store.getCode(tokenHash)) ?? blank(tokenHash);
  if (row.sent_at && now - Date.parse(row.sent_at) < RESEND_SECONDS * 1000) throw new SignError(`Please wait ${RESEND_SECONDS} seconds before asking for another code.`, 429);
  const windowOpen = row.window_start && now - Date.parse(row.window_start) < 3600_000;
  const sends = windowOpen ? row.sends : 0;
  if (sends >= SENDS_PER_HOUR) throw new SignError("Too many codes asked for. Please try again in an hour, or reply to the email for help.", 429);

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await store.putCode({
    ...row,
    code_hash: codeHash(tokenHash, code),
    expires_at: new Date(now + CODE_MINUTES * 60_000).toISOString(),
    tries: 0,
    sent_at: new Date(now).toISOString(),
    sends: sends + 1,
    window_start: windowOpen ? row.window_start : new Date(now).toISOString(),
    session_hash: null,
    verified_at: null,
  });
  const me = open[0];
  const titles: string[] = [];
  const envelopes: Array<Envelope | null> = [];
  for (const r of open) {
    const e = await store.envelope(r.envelope_id);
    envelopes.push(e);
    titles.push(e?.title ?? "Document");
  }
  const t = await target(store, me, via);
  const log = (detail: string) => Promise.all(open.map((r) => store.addEvent({ envelope_id: r.envelope_id, signer_id: r.id, event: "code_sent", ip: who.ip, user_agent: who.ua, detail })));
  if (store.kind === "memory") {
    await log(t.channel === "email" ? t.to : `${t.to} by ${CHANNEL_TEXT[t.channel]}`);
    return { to: t.to, channel: t.channel, devCode: code };
  }
  let fellBack = false;
  if (t.channel !== "email" && t.phone) {
    if (await sendPhoneCode(t.channel, t.phone, code)) {
      await log(`${t.to} by ${CHANNEL_TEXT[t.channel]}`);
      return { to: t.to, channel: t.channel };
    }
    fellBack = true; // WhatsApp / SMS didn't go: email it instead, so nobody is stuck
  }
  /* 0258: for option certificates the code email carries the vesting's own subject line, with the code in it */
  const subject = await certificateSubject(envelopes, "code", false, code);
  const ok = await notify({ kind: "code", to: me.email, name: me.name, role: me.role, link: `${origin}/sign/${token}`, documents: titles, message: null, code, ...(subject ? { subject } : {}) });
  if (!ok) throw new SignError("We couldn't send the code just now. Please try again in a minute.", 502);
  await log(fellBack ? `${maskEmail(me.email)} by email (${CHANNEL_TEXT[t.channel]} didn't go through)` : maskEmail(me.email));
  return { to: maskEmail(me.email), channel: "email", ...(fellBack ? { fellBack } : {}) };
}

/** Check a code. Returns the browser secret to keep in a cookie. */
export async function verifyCode(store: SignStore, token: string, code: string, who: Who): Promise<string> {
  const { tokenHash, rows } = await rowsFor(store, token);
  const row = await store.getCode(tokenHash);
  if (!row?.code_hash || !row.expires_at) throw new SignError("Please ask for a code first.", 400);
  if (Date.parse(row.expires_at) < Date.now()) throw new SignError("That code has expired. Please ask for a new one.", 410);
  if (row.tries >= TRIES) throw new SignError("Too many wrong tries. Please ask for a new code.", 429);
  const clean = code.replace(/\D/g, "");
  if (clean.length !== 6 || !same(codeHash(tokenHash, clean), row.code_hash)) {
    const tries = row.tries + 1;
    await store.putCode({ ...row, tries });
    if (tries >= TRIES) for (const r of rows.filter((x) => x.status === "invited")) await store.addEvent({ envelope_id: r.envelope_id, signer_id: r.id, event: "code_locked", ip: who.ip, user_agent: who.ua, detail: `${TRIES} wrong codes` });
    throw new SignError(tries >= TRIES ? "Too many wrong tries. Please ask for a new code." : `That code isn't right. ${TRIES - tries} ${TRIES - tries === 1 ? "try" : "tries"} left.`, 400);
  }
  const secret = randomBytes(32).toString("base64url");
  await store.putCode({ ...row, code_hash: null, tries: 0, session_hash: sha(secret), verified_at: new Date().toISOString() });
  for (const r of rows.filter((x) => x.status === "invited")) {
    await store.addEvent({ envelope_id: r.envelope_id, signer_id: r.id, event: "code_verified", ip: who.ip, user_agent: who.ua, detail: maskEmail(r.email) });
    await signerStep(store, r.envelope_id, r.position, "code"); // 0221
    await watchLine(store, r.envelope_id, r.position, "code"); // 0321
  }
  return secret;
}

/** Has this browser confirmed the code for this link in the last 30 minutes? */
export async function isVerified(store: SignStore, token: string, secret: string | undefined): Promise<boolean> {
  if (!secret || !isTokenShape(token)) return false;
  const row = await store.getCode(hashToken(token)).catch(() => null);
  if (!row?.session_hash || !row.verified_at) return false;
  if (Date.now() - Date.parse(row.verified_at) > VERIFIED_MINUTES * 60_000) return false;
  return same(sha(secret), row.session_hash);
}
