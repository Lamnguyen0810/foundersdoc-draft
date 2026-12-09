import "server-only";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/sign/notify";
import { maskEmail } from "@/lib/sign/code";
import { postToSlack } from "@/lib/sign/slack";
import type { Envelope, SignStore } from "@/lib/sign/store";
import { addYears, fmtDay } from "./vesting";
import { batchSignedEmail } from "./batch-signed-email";
import { paymentCc } from "./payment-email";
import { trueCc } from "./test-mode";

/**
 * 0356 (Rachel, 9 Dec 2026): once every Option Certificate of a vesting is signed by everyone, the
 * company's contact (Aditya for HitPay) gets one confirmation email, CC Founders Doc (ESOP_CC_EMAILS).
 *
 * A vesting = the same company, the same batch of holders and the same tranche. Its certificates are
 * the FD Sign requests matched to those holders for that tranche (not cancelled, not drafts). Called
 * when one of them completes; it only emails when all of them are completed, and only once (an event
 * "batch_signed" on each of the vesting's requests marks it done). In a simulation (email_override)
 * it goes to the simulation inbox only, with no CC.
 *
 * Jovelle (Rachel: "if he hasn't approved yet then just Aditya"): only the contact for now. Anyone
 * else is a one-line change here once Aditya approves.
 */
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MARK = "batch_signed";

/** All of the vesting's certificates are signed (and there is at least one). Pure, for tests. */
export const batchComplete = (certs: Array<{ status: string }>) => certs.length > 0 && certs.every((c) => c.status === "completed");

export async function batchSigned(store: SignStore, env: Envelope, origin: string): Promise<void> {
  if (!env.esop_holder_id || !env.esop_tranche || store.kind === "memory" || !isAdminClientConfigured()) return;
  const db = supabaseAdmin();
  const h = (await db.from("esop_holders").select("batch, company_id").eq("id", env.esop_holder_id).maybeSingle()).data as { batch: number; company_id: string } | null;
  if (!h) return;
  const holders = ((await db.from("esop_holders").select("id, name").eq("company_id", h.company_id).eq("batch", h.batch)).data ?? []) as Array<{ id: string; name: string }>;
  const certs = ((
    await db
      .from("sign_envelopes")
      .select("id, status, esop_holder_id, completed_at, created_at")
      .eq("esop_tranche", env.esop_tranche)
      .in(
        "esop_holder_id",
        holders.map((x) => x.id),
      )
      .not("status", "in", "(voided,draft)")
  ).data ?? []) as Array<{ id: string; status: string; esop_holder_id: string; completed_at: string | null; created_at: string }>;
  if (!batchComplete(certs)) return;
  /* a certificate sent again (the earlier one also completed): list each holder once, the latest */
  const latest = new Map<string, (typeof certs)[number]>();
  for (const x of certs) if (!latest.has(x.esop_holder_id) || x.created_at > latest.get(x.esop_holder_id)!.created_at) latest.set(x.esop_holder_id, x);

  /* once per vesting: if any of its requests already says so, it was sent */
  for (const c of certs) if ((await store.events(c.id)).some((e) => e.event === MARK)) return;

  const c = (await db.from("esop_companies").select("name, slug, contact_name, contact_email, email_override").eq("id", h.company_id).maybeSingle()).data as {
    name: string | null;
    slug: string;
    contact_name: string | null;
    contact_email: string | null;
    email_override: string | null;
  } | null;
  if (!c) return;
  const sim = c.email_override?.trim() || null;
  const to = (sim ?? c.contact_email ?? "").trim();
  if (!EMAIL.test(to)) return;
  const start = ((await db.from("esop_batches").select("vesting_start").eq("company_id", h.company_id).eq("batch", h.batch).maybeSingle()).data as { vesting_start?: string | null } | null)?.vesting_start;
  const name = new Map(holders.map((x) => [x.id, x.name]));
  const day = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" }) : "";

  /* mark first, so a second completion a moment later doesn't email again */
  for (const x of certs) await store.addEvent({ envelope_id: x.id, signer_id: null, event: MARK, ip: null, user_agent: null, detail: maskEmail(to) });

  const mail = batchSignedEmail({
    company: c.name ?? "",
    slug: c.slug,
    contact_name: sim ? null : c.contact_name,
    vest_date_text: start ? fmtDay(addYears(start, env.esop_tranche)) : "",
    tranche: env.esop_tranche,
    certificates: [...latest.values()]
      .map((x) => ({ holder: name.get(x.esop_holder_id) ?? "Option holder", signed_on: day(x.completed_at), at: x.completed_at ?? "" }))
      .sort((a, b) => a.holder.localeCompare(b.holder))
      .map(({ holder, signed_on }) => ({ holder, signed_on })),
    dashboard: `${origin}/esop/${c.slug}`,
  });
  const cc = trueCc() ? paymentCc(to, [], Boolean(sim)) : [];
  const ok = await sendEmail({ kind: "esop_batch_signed", to, name: c.contact_name ?? "", subject: mail.subject, html: mail.html, text: mail.text, link: `${origin}/esop/${c.slug}`, cc });
  await postToSlack(
    ok
      ? `✅ ${mail.subject.replace(/^.*?: /, "")} · confirmation emailed to ${maskEmail(to)}${cc.length ? ` (cc ${cc.length})` : ""}`
      : `⚠️ All certificates of this vesting are signed, but the confirmation email to ${maskEmail(to)} could not be sent. Please send it by hand.`,
    null,
    null,
    Boolean(sim),
  );
}
