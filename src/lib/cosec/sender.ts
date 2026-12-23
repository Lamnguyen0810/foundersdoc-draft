/**
 * 0433: who an email goes out as, and how a send is approved. Pure, so it can be tested.
 *
 * Nothing here is fixed to one firm. Each "sender" is a profile kept in public.cosec_senders (supabase/193):
 * the name and logo in the email, the subject tag ("FD" in "FD x Harlow Cosec"), the sign-off, the mailbox it
 * is sent from, who is copied, where the "for approval" preview goes, and who may approve. A firm that later
 * uses the dashboard for its own clients gets a profile of its own; each client's file can name the profile
 * its emails use (data.senderId), otherwise the first profile is used.
 *
 * SITE_SENDER is only the starting point when no profile has been saved yet (before supabase/193 is run, or in
 * the local preview): the site owner's own details, as the emails had before 0433. It is not used once a
 * profile exists, and it can be changed on the Sending email page like any other.
 */

export type MailStatus = { provider: "microsoft"; address: string; connectedAt: string; error?: string | null };

export type SenderProfile = {
  id: string;
  /** shown at the top of the email when there is no logo, and as the From name of a draft */
  brand: string;
  /** the subject tag: "<tag> x <client> Cosec" */
  tag: string;
  /** the small black badge above the title */
  badge: string;
  /** the name under "Kind regards," */
  signOff: string;
  website?: string;
  logoUrl?: string;
  /** a picture of the website button; without one, a plain link button is drawn */
  buttonUrl?: string;
  /** the mailbox the emails go from; a connected mailbox must be this one */
  fromAddress: string;
  replyTo?: string;
  cc: string[];
  /** where a "for approval" preview goes before anything reaches the client */
  previewTo: string[];
  /** the logins who may approve and send; with none, nothing can be sent from the dashboard (drafts still work) */
  approvers: string[];
  /** the connected mailbox (status only: the token never leaves the server) */
  mail?: MailStatus | null;
};

export const SITE_SENDER: SenderProfile = {
  id: "founders-doc",
  brand: "Founders Doc",
  tag: "FD",
  badge: "FD COSEC",
  signOff: "Founders Doc",
  website: "https://foundersdoc.com",
  logoUrl: "https://foundersdoc.com/email/hitpay-esop/fd-logo.png",
  buttonUrl: "https://foundersdoc.com/email/hitpay-esop/button.png",
  fromAddress: "fd.documents@foundersdoc.com",
  replyTo: "fd.cosec@foundersdoc.com",
  cc: ["administrator@foundersdoc.com", "fd.cosec@foundersdoc.com"],
  previewTo: ["administrator@foundersdoc.com"],
  approvers: [],
  mail: null,
};

const EMAIL = /^[^\s@<>,;"']{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/i;
export const isEmail = (e: string) => EMAIL.test(e);
const ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const HTTPS = /^https:\/\/[^\s"'<>]{3,300}$/i;
const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f<>]/g, "")
    .trim()
    .slice(0, max);

/** "a@x.com, b@y.com; c@z.com" (or a list) → lower-case addresses, no repeats. Null if any is not an address. */
export function parseEmails(raw: unknown, max: number): string[] | null {
  const parts = (Array.isArray(raw) ? raw.map(String) : String(raw ?? "").split(/[,;\s]+/)).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const list = Array.from(new Set(parts));
  if (list.length > max || !list.every(isEmail)) return null;
  return list;
}

/** A profile from the settings form: checked and tidied. The mailbox status is never taken from the form. */
export function checkSender(raw: unknown): { ok: true; sender: SenderProfile } | { ok: false; error: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const id = clean(r.id, 40).toLowerCase();
  if (!ID.test(id)) return { ok: false, error: "The profile's short name: 2 to 40 letters, numbers or dashes (for example founders-doc)." };
  const brand = clean(r.brand, 80);
  if (!brand) return { ok: false, error: "Add the firm's name." };
  const tag = clean(r.tag, 24);
  if (!tag) return { ok: false, error: "Add the subject tag (for example FD)." };
  const badge = clean(r.badge, 30) || `${tag} COSEC`.toUpperCase();
  const signOff = clean(r.signOff, 80) || brand;
  const fromAddress = clean(r.fromAddress, 200).toLowerCase();
  if (!isEmail(fromAddress)) return { ok: false, error: "Add the mailbox the emails go from." };
  const replyTo = clean(r.replyTo, 200).toLowerCase();
  if (replyTo && !isEmail(replyTo)) return { ok: false, error: "The reply-to address is not an email address." };
  const urls: Record<"website" | "logoUrl" | "buttonUrl", string> = { website: "", logoUrl: "", buttonUrl: "" };
  for (const k of ["website", "logoUrl", "buttonUrl"] as const) {
    const v = clean(r[k], 300);
    if (v && !HTTPS.test(v)) return { ok: false, error: `${k === "website" ? "The website" : k === "logoUrl" ? "The logo" : "The button picture"} must be an https:// link.` };
    urls[k] = v;
  }
  const cc = parseEmails(r.cc, 6);
  if (!cc) return { ok: false, error: "Copied (Cc): up to 6 email addresses." };
  const previewTo = parseEmails(r.previewTo, 6);
  if (!previewTo?.length) return { ok: false, error: "Add at least one address for the approval preview (up to 6)." };
  const approvers = parseEmails(r.approvers, 10);
  if (!approvers) return { ok: false, error: "Who may approve: up to 10 email addresses (their login)." };
  return {
    ok: true,
    sender: { id, brand, tag, badge, signOff, website: urls.website || undefined, logoUrl: urls.logoUrl || undefined, buttonUrl: urls.buttonUrl || undefined, fromAddress, replyTo: replyTo || undefined, cc, previewTo, approvers, mail: null },
  };
}

/** The profile a client's emails go out as: the one its file names, else the first. */
export function senderOf(senders: SenderProfile[], senderId?: string | null): SenderProfile {
  return senders.find((s) => s.id === senderId) ?? senders[0] ?? SITE_SENDER;
}

/** "FD x Harlow Cosec"; with no short name on the file, "Founders Doc Cosec" (and the subject adds the full name). */
export function subjectTag(s: Pick<SenderProfile, "tag" | "brand">, shortName?: string | null): string {
  const short = (shortName ?? "").replace(/\s*\(test\)\s*/i, "").trim();
  return short ? `${s.tag} x ${short} Cosec` : `${s.brand} Cosec`;
}

export const canApprove = (s: Pick<SenderProfile, "approvers">, login?: string | null) => !!login && s.approvers.includes(login.trim().toLowerCase());

/** Whether the dashboard can send for this profile, and if not, what is missing (in words for the team). */
export function sendReady(s: SenderProfile, microsoftSetUp: boolean): { ok: true } | { ok: false; why: string } {
  if (!microsoftSetUp) return { ok: false, why: "Sending from the dashboard is not switched on yet on the server. Download the draft instead." };
  if (!s.mail) return { ok: false, why: `The mailbox ${s.fromAddress} is not connected yet (Sending email page). Download the draft instead.` };
  if (s.mail.error) return { ok: false, why: `${s.mail.error} Download the draft instead.` };
  if (!s.approvers.length) return { ok: false, why: "No one is set to approve emails yet (Sending email page). Download the draft instead." };
  return { ok: true };
}

/* ── Sends waiting for approval ─────────────────────────────────────── */

export type OutboxStatus = "pending" | "sent" | "cancelled" | "failed";

export type OutboxItem = {
  id: string;
  senderId: string;
  slug: string;
  kind: "agm-method";
  fye: string;
  to: string[];
  cc: string[];
  replyTo?: string;
  subject: string;
  status: OutboxStatus;
  requestedBy: string;
  requestedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  error?: string;
};

/** Who may do what with a send: an approver approves; the person who asked, or an approver, cancels. */
export function outboxRights(item: Pick<OutboxItem, "status" | "requestedBy">, s: Pick<SenderProfile, "approvers">, login?: string | null) {
  const me = (login ?? "").trim().toLowerCase();
  const pending = item.status === "pending";
  return { approve: pending && canApprove(s, me), cancel: pending && (canApprove(s, me) || (!!me && item.requestedBy.toLowerCase() === me)) };
}

/** The line at the top of the preview the approvers get, so it cannot be mistaken for the client's email. */
export function previewBanner(o: { to: string[]; requestedBy: string; approveUrl: string }): { html: string; text: string } {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
  const to = o.to.join(", ");
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fff6dc" style="width:100%;background-color:#fff6dc;"><tr><td align="center" style="padding:14px 12px;font-family:Inter,Arial,sans-serif;font-size:14px;line-height:21px;color:#161616;"><b>For approval: not sent to the client yet.</b><br>To: ${esc(to)} &middot; asked by ${esc(o.requestedBy)}<br><a href="${esc(o.approveUrl)}" style="color:#161616;font-weight:bold;">Approve or cancel it on the dashboard</a>. The buttons below open the dashboard, not the client&rsquo;s page.</td></tr></table>`,
    text: `FOR APPROVAL: not sent to the client yet.\nTo: ${to} (asked by ${o.requestedBy})\nApprove or cancel it on the dashboard: ${o.approveUrl}\n\n`,
  };
}
