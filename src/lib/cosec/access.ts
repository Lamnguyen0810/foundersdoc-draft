import "server-only";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/sign/notify";
import { maskEmail } from "@/lib/sign/code";
import { teamNotice } from "@/lib/sign/slack";
import { cosecAccessEmail, cosecCodeEmail } from "./access-email";

/**
 * Password-free access to a Cosec dashboard (0383), the same three parts as the ESOP dashboard's (0264, 0266):
 *
 *   invite  Founders Doc's "Email access" button: an email whose button opens /cosec/access. It signs nobody
 *           in, so forwarding it gives nothing away.
 *   code    /cosec/access: the person types their email; if it is on a dashboard, a 6-digit code goes to that
 *           address (Supabase's own one-time code). Typing it signs them in.
 *   notice  a client's sign-in is posted in the Cosec Slack channel (COSEC_SLACK_CHANNEL). Founders Doc's own
 *           logins are not.
 *
 * Emails go to that one address only, never copied. They are handed to the same Zap, with the same `kind`, as
 * the ESOP access emails, so they are delivered the same way with nothing new to set up.
 */

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const RESEND_MS = 30_000;
const MAX_TRIES = 5;
const lastSent = new Map<string, number>();
const tries = new Map<string, number>();

export type AccessResult = "sent" | "not_member" | "too_soon" | "failed" | "unavailable" | "bad_email";
type Dashboard = { slug: string; name: string; shortName?: string };

export const cleanEmail = (raw: unknown) => String(raw ?? "").trim().toLowerCase();
export const isEmail = (e: string) => EMAIL.test(e) && e.length <= 200;
export const cosecChannel = () => process.env.COSEC_SLACK_CHANNEL?.trim() ?? "";

/** The dashboards this address may open, oldest first. Archived ones are left out. */
export async function dashboardsOf(email: string): Promise<Dashboard[]> {
  const db = supabaseAdmin();
  const m = await db.from("cosec_members").select("company_id, added_at").eq("email", email).order("added_at");
  const ids = ((m.data ?? []) as Array<{ company_id: string }>).map((x) => x.company_id);
  if (!ids.length) return [];
  const c = await db.from("cosec_companies").select("id, slug, name, status, data").in("id", ids);
  const rows = (c.data ?? []) as Array<{ id: string; slug: string; name: string; status: string | null; data: { shortName?: string } | null }>;
  return ids
    .map((id) => rows.find((r) => r.id === id))
    .filter((r): r is (typeof rows)[number] => !!r && !/archiv/i.test(r.status ?? ""))
    .map((r) => ({ slug: r.slug, name: r.name, shortName: r.data?.shortName }));
}

/** Founders Doc's button: invite a person who is already on `slug`. */
export async function sendInvite(rawEmail: string, origin: string, slug: string): Promise<AccessResult> {
  const email = cleanEmail(rawEmail);
  if (!isEmail(email)) return "bad_email";
  if (!isAdminClientConfigured()) return "unavailable";
  const company = (await dashboardsOf(email)).find((c) => c.slug === slug);
  if (!company) return "not_member";
  const mail = cosecAccessEmail({ company: company.name, shortName: company.shortName, email, origin });
  const ok = await sendEmail({ kind: "esop_access", to: email, name: "", subject: mail.subject, html: mail.html, text: mail.text, link: `${origin}/fd-cosec/clients-access`, cc: [] });
  return ok ? "sent" : "failed";
}

/** /cosec/access: a 6-digit code to this address, if it is on a dashboard. */
export async function sendCode(rawEmail: string): Promise<AccessResult> {
  const email = cleanEmail(rawEmail);
  if (!isEmail(email)) return "bad_email";
  if (!isAdminClientConfigured()) return "unavailable";
  const company = (await dashboardsOf(email))[0];
  if (!company) return "not_member";
  const now = Date.now();
  if (now - (lastSent.get(email) ?? 0) < RESEND_MS) return "too_soon";
  /* Supabase makes the one-time code (and the account, the first time); it is checked by Supabase too */
  const { data, error } = await supabaseAdmin().auth.admin.generateLink({ type: "magiclink", email });
  const code = data?.properties?.email_otp;
  if (error || !code) {
    console.error("[cosec access] no code:", error?.message);
    return "failed";
  }
  lastSent.set(email, now);
  tries.delete(email);
  const mail = cosecCodeEmail({ company: company.name, shortName: company.shortName, code });
  const ok = await sendEmail({ kind: "esop_access_code", to: email, name: "", subject: mail.subject, html: mail.html, text: mail.text, link: "", cc: [] });
  if (!ok) lastSent.delete(email);
  return ok ? "sent" : "failed";
}

/** Too many wrong codes for this address: stop until a new code is asked for. */
export function countTry(email: string): boolean {
  const n = (tries.get(email) ?? 0) + 1;
  tries.set(email, n);
  return n <= MAX_TRIES;
}

/** After a code is accepted: where to go, and tell the team when a client's login gets in. */
export async function afterSignIn(email: string, isFounder: boolean): Promise<string> {
  tries.delete(email);
  const company = (await dashboardsOf(email))[0];
  if (!company) return "/cosec/access";
  if (!isFounder && !/@foundersdoc\.com$/.test(email)) {
    await teamNotice(`🔓 ${maskEmail(email)} has just signed in to the ${company.name} Cosec dashboard`, cosecChannel()).catch(() => false);
  }
  return `/cosec/${company.slug}`;
}
