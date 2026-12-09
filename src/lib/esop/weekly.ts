import "server-only";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/sign/notify";
import { maskEmail } from "@/lib/sign/code";
import { postToSlack } from "@/lib/sign/slack";
import { signStore } from "@/lib/sign/store";
import { addYears, fmtDay } from "./vesting";
import { paymentCc } from "./payment-email";
import { trueCc } from "./test-mode";
import { weeklyCounts, weeklyEmail, type WeeklyVesting } from "./weekly-email";

/**
 * 0357 (Rachel, 9 Dec 2026): every Friday at 12pm Singapore time (vercel.json), each ESOP company with
 * an Option Certificate still waiting for a signature gets one email to its contact (Aditya for
 * HitPay), CC Founders Doc: each open vesting, each certificate, who has signed and who hasn't.
 * Nothing open, no email. Founders Doc's own approval step (role "Approver") is not listed.
 * Once a week at most (event "weekly_update" on the open requests). In a simulation (email_override)
 * it goes to the simulation inbox only, with no CC. Contact only for now (Jovelle not approved yet).
 */
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MARK = "weekly_update";
const day = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Singapore",
      })
    : null;

type Env = {
  id: string;
  status: string;
  esop_holder_id: string;
  esop_tranche: number;
  created_at: string;
};
type Sig = {
  envelope_id: string;
  position: number;
  name: string;
  role: string;
  status: string;
  signed_at: string | null;
};

export async function weeklyUpdates(
  origin: string,
  dry = false,
): Promise<
  Array<{
    company: string;
    to: string;
    sent: boolean;
    open: number;
    html?: string;
  }>
> {
  if (!isAdminClientConfigured()) return [];
  const db = supabaseAdmin();
  const store = signStore();
  const out: Array<{
    company: string;
    to: string;
    sent: boolean;
    open: number;
    html?: string;
  }> = [];
  const companies = ((
    await db
      .from("esop_companies")
      .select("id, name, slug, contact_name, contact_email, email_override")
  ).data ?? []) as Array<{
    id: string;
    name: string | null;
    slug: string;
    contact_name: string | null;
    contact_email: string | null;
    email_override: string | null;
  }>;
  for (const c of companies) {
    const holders = ((
      await db
        .from("esop_holders")
        .select("id, name, batch")
        .eq("company_id", c.id)
    ).data ?? []) as Array<{ id: string; name: string; batch: number }>;
    if (!holders.length) continue;
    const open = ((
      await db
        .from("sign_envelopes")
        .select("id, status, esop_holder_id, esop_tranche, created_at")
        .eq("status", "sent")
        .not("esop_tranche", "is", null)
        .in(
          "esop_holder_id",
          holders.map((h) => h.id),
        )
    ).data ?? []) as Env[];
    if (!open.length) continue;
    const holder = new Map(holders.map((h) => [h.id, h]));

    /* the vestings with something open, and all their certificates (signed ones too) */
    const keys = [
      ...new Set(
        open.map(
          (e) => `${holder.get(e.esop_holder_id)?.batch}|${e.esop_tranche}`,
        ),
      ),
    ];
    const vestings: WeeklyVesting[] = [];
    const markIds: string[] = [];
    for (const k of keys) {
      const [batch, tranche] = k.split("|").map(Number);
      const ids = holders.filter((h) => h.batch === batch).map((h) => h.id);
      const envs = ((
        await db
          .from("sign_envelopes")
          .select("id, status, esop_holder_id, esop_tranche, created_at")
          .eq("esop_tranche", tranche)
          .in("esop_holder_id", ids)
          .not("status", "in", "(voided,draft)")
      ).data ?? []) as Env[];
      /* a certificate sent again: the latest per holder */
      const latest = new Map<string, Env>();
      for (const e of envs)
        if (
          !latest.has(e.esop_holder_id) ||
          e.created_at > latest.get(e.esop_holder_id)!.created_at
        )
          latest.set(e.esop_holder_id, e);
      const list = [...latest.values()];
      const sigs = ((
        await db
          .from("sign_signers")
          .select("envelope_id, position, name, role, status, signed_at")
          .in(
            "envelope_id",
            list.map((e) => e.id),
          )
          .order("position")
      ).data ?? []) as Sig[];
      const start = (
        (
          await db
            .from("esop_batches")
            .select("vesting_start")
            .eq("company_id", c.id)
            .eq("batch", batch)
            .maybeSingle()
        ).data as { vesting_start?: string | null } | null
      )?.vesting_start;
      vestings.push({
        vest_date_text: start ? fmtDay(addYears(start, tranche)) : "",
        tranche,
        certificates: list
          .map((e) => ({
            holder: holder.get(e.esop_holder_id)?.name ?? "Option holder",
            people: sigs
              .filter(
                (s) => s.envelope_id === e.id && !/^approver$/i.test(s.role),
              )
              .map((s) => ({
                name: s.name,
                role: s.role,
                signed_on: s.status === "signed" ? day(s.signed_at) : null,
              })),
          }))
          .sort((a, b) => a.holder.localeCompare(b.holder)),
      });
      markIds.push(...list.filter((e) => e.status === "sent").map((e) => e.id));
    }

    const sim = c.email_override?.trim() || null;
    const to = (sim ?? c.contact_email ?? "").trim();
    if (!EMAIL.test(to)) continue;
    /* once a week: skip if any open request had this update in the last 5 days */
    if (!dry && store !== "no-secret-key") {
      let recent = false;
      for (const id of markIds)
        if (
          (await store.events(id)).some(
            (e) =>
              e.event === MARK &&
              Date.now() - Date.parse(e.at) < 5 * 86_400_000,
          )
        )
          recent = true;
      if (recent) continue;
    }
    const mail = weeklyEmail({
      company: c.name ?? "",
      slug: c.slug,
      contact_name: sim ? null : c.contact_name,
      today_text: day(new Date().toISOString()) ?? "",
      vestings: vestings.sort((a, b) =>
        a.vest_date_text.localeCompare(b.vest_date_text),
      ),
      dashboard: `${origin}/esop/${c.slug}`,
    });
    const k = weeklyCounts({ vestings });
    if (dry) {
      out.push({
        company: c.name ?? c.slug,
        to: maskEmail(to),
        sent: false,
        open: k.open,
        html: mail.html,
      });
      continue;
    }
    if (store !== "no-secret-key")
      for (const id of markIds)
        await store.addEvent({
          envelope_id: id,
          signer_id: null,
          event: MARK,
          ip: null,
          user_agent: null,
          detail: maskEmail(to),
        });
    const cc = trueCc() ? paymentCc(to, [], Boolean(sim)) : [];
    const ok = await sendEmail({
      kind: "esop_weekly",
      to,
      name: c.contact_name ?? "",
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      link: `${origin}/esop/${c.slug}`,
      cc,
    });
    await postToSlack(
      ok
        ? `🗓️ Weekly signing update emailed to ${maskEmail(to)}${cc.length ? ` (cc ${cc.length})` : ""}: ${k.done}/${k.total} fully signed${k.waiting.length ? ` · still to sign: ${k.waiting.join(", ")}` : ""}`
        : `⚠️ The weekly signing update to ${maskEmail(to)} could not be sent. Please send it by hand.`,
      null,
      null,
      Boolean(sim),
    );
    out.push({
      company: c.name ?? c.slug,
      to: maskEmail(to),
      sent: ok,
      open: k.open,
    });
  }
  return out;
}
