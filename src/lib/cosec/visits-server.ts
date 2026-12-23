import "server-only";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { teamNotice } from "@/lib/sign/slack";
import { maskEmail } from "@/lib/sign/code";
import { cosecChannel } from "./access";
import { visitStep, type VisitRow } from "./visits";

/** 0434: note that a client's own login opened its dashboard, and tell the team when it matters. Never throws. */
export async function recordVisit(slug: string, rawEmail: string | undefined, signedInAt?: string): Promise<void> {
  try {
    const email = (rawEmail ?? "").trim().toLowerCase();
    if (!email || /@foundersdoc\.com$/.test(email) || !isAdminClientConfigured()) return;
    const db = supabaseAdmin();
    const co = await db.from("cosec_companies").select("id, name").eq("slug", slug).maybeSingle();
    const company = co.data as { id: string; name: string } | null;
    if (!company) return;
    const r = await db.from("cosec_visits").select("first_at, last_at, visits").eq("company_id", company.id).eq("email", email).maybeSingle();
    if (r.error) return; /* supabase/194 not run yet */
    const step = visitStep(r.data as VisitRow | null, Date.now(), signedInAt);
    if (!step.write) return;
    const now = new Date().toISOString();
    const up = r.data
      ? await db.from("cosec_visits").update({ last_at: now, visits: step.visits }).eq("company_id", company.id).eq("email", email)
      : await db.from("cosec_visits").insert({ company_id: company.id, email, first_at: now, last_at: now, visits: 1 });
    if (up.error) return;
    if (step.notify === "first") await teamNotice(`🎁 ${maskEmail(email)} has opened the ${company.name} Cosec dashboard for the first time`, cosecChannel());
    else if (step.notify === "back") await teamNotice(`👀 ${maskEmail(email)} is back on the ${company.name} Cosec dashboard (visit ${step.visits})`, cosecChannel());
  } catch {
    /* a visit note must never stop the page */
  }
}
