import "server-only";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { ENVELOPE_TEXT, FAIR_USE, FREE_SIGN, FREE_SIGN_DAYS, FREE_SIGN_SINCE, SIGN_ONLY, SIGN_PLANS, biggerPlan, isPremium, signPricingOn, type SignTier } from "@/lib/billing/sign-plans";
import { dailyLimit, startOfDaySgt, startOfMonthSgt, type SignAccount } from "./account";
import type { SignStore } from "./store";

/**
 * What this sender may still send (0223). FD_SIGN_PRICING=on: the monthly plan from their FD AI
 * membership or their FD Sign plan, whichever is bigger (lib/billing/sign-plans.ts, 0225). Off (today): the daily Beta limit, phone codes unmetered.
 */
export function signPricingLive(): boolean {
  return signPricingOn();
}

export interface Allowance {
  live: boolean;
  tier: SignTier;
  label: string;
  /** "day" (Beta), "month" (a plan: FD Sign or FD AI membership), "free" (no plan: the free week) or
   *  "envelopes" (0399: envelopes bought, plus what the free week gave) */
  per: "day" | "month" | "free" | "envelopes";
  used: number;
  /** null = no limit (Unlimited: FAIR_USE behind the scenes); 0 = no plan */
  limit: number | null;
  /** 0236: premium plan (WhatsApp / SMS code, status emails) */
  premium: boolean;
  /** 0236: the free week's last moment (ISO), once it has started; null = not started yet */
  endsAt?: string | null;
  /** 0302: a Founders Doc admin account: no free week, no limit */
  admin?: boolean;
}

/** 0302: a Founders Doc admin account (profiles.role = 'admin', the same as /admin): FD Sign has no limit for it */
export async function isSignAdmin(userId: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !isAdminClientConfigured()) return process.env.FD_SIGN_PREVIEW_ADMIN === "1";
  const { data } = await supabaseAdmin().from("profiles").select("role").eq("id", userId).maybeSingle();
  return (data as { role?: string } | null)?.role === "admin";
}

/** 0399: every envelope this account has bought (sign_envelope_purchases, written only by the Stripe webhook). */
export async function envelopesBought(userId: string): Promise<number> {
  if (!isSupabaseConfigured() || !isAdminClientConfigured()) return Math.max(0, Number(process.env.FD_SIGN_PREVIEW_ENVELOPES ?? 0) || 0);
  const { data, error } = await supabaseAdmin().from("sign_envelope_purchases").select("envelopes").eq("user_id", userId);
  if (error) return 0;
  return ((data ?? []) as { envelopes: number }[]).reduce((n, r) => n + (Number(r.envelopes) || 0), 0);
}

/**
 * 0399: what a sender with no plan may send: the free week's requests (FREE_SIGN, or what they used of
 * them once the week is over) plus every envelope bought. Sent requests are counted from launch, so a
 * bought envelope is used once and never expires. Pure, so it can be tested.
 */
export function noPlanAllowance(x: { used: number; usedInFreeWeek: number; bought: number; endsAt: string | null; now?: number }): Pick<Allowance, "per" | "used" | "limit" | "label" | "premium" | "endsAt"> {
  const over = !!x.endsAt && (x.now ?? Date.now()) > Date.parse(x.endsAt);
  const free = over ? Math.min(x.usedInFreeWeek, FREE_SIGN) : FREE_SIGN;
  if (x.bought > 0) return { per: "envelopes", used: x.used, limit: free + x.bought, label: "Envelopes", premium: true, endsAt: x.endsAt };
  return { per: "free", used: x.used, limit: over ? Math.min(x.used, FREE_SIGN) : FREE_SIGN, label: "Free week", premium: false, endsAt: x.endsAt };
}

export async function tierOf(userId: string): Promise<SignTier> {
  const pick = (t: string | undefined): SignTier => (t && t in SIGN_PLANS ? (t as SignTier) : "none");
  if (!isSupabaseConfigured() || !isAdminClientConfigured()) return pick(process.env.FD_SIGN_PREVIEW_TIER);
  const db = supabaseAdmin();
  /* 0225: an FD AI membership (active_membership, which SQL 131 keeps to basic/pro/unlimited) and an
     FD Sign plan of its own can both be running; the bigger allowance counts. */
  const [m, s] = await Promise.all([
    db.rpc("active_membership", { p_user_id: userId }),
    db.from("subscriptions").select("tier").eq("user_id", userId).in("status", ["trialing", "active", "past_due"]).in("tier", SIGN_ONLY),
  ]);
  let tier = pick((m.data as Array<{ tier?: string }> | null)?.[0]?.tier);
  for (const row of (s.data as Array<{ tier?: string }> | null) ?? []) tier = biggerPlan(tier, pick(row.tier));
  return tier;
}

export async function allowance(me: SignAccount, store: SignStore): Promise<Allowance> {
  if (!signPricingLive()) {
    return { live: false, tier: "none", label: "Beta", per: "day", used: await store.sentSince(me.id, startOfDaySgt()), limit: dailyLimit(), premium: false };
  }
  const [tier, admin] = await Promise.all([tierOf(me.id), isSignAdmin(me.id).catch(() => false)]);
  if (admin) return { live: true, tier: "unlimited", label: "Admin account", per: "month", used: await store.sentSince(me.id, startOfMonthSgt()), limit: null, premium: true, admin: true };
  /* 0236: no plan yet = a free week, up to FREE_SIGN requests, from their first request after launch (FREE_SIGN_SINCE).
     Once the week is over, no more free requests (limit = what they used, so none are left). */
  if (tier === "none") {
    const since = new Date(FREE_SIGN_SINCE).toISOString();
    const [used, first, bought] = await Promise.all([store.sentSince(me.id, since), store.firstSentSince(me.id, since), envelopesBought(me.id)]);
    const endsAt = first ? new Date(Date.parse(first) + FREE_SIGN_DAYS * 86_400_000).toISOString() : null;
    /* what they sent inside the free week: from their first request to the week's end */
    const usedInFreeWeek = endsAt && Date.now() > Date.parse(endsAt) ? used - (await store.sentSince(me.id, endsAt)) : used;
    return { live: true, tier, ...noPlanAllowance({ used, usedInFreeWeek, bought, endsAt }) };
  }
  const plan = SIGN_PLANS[tier];
  return { live: true, tier, label: plan.label, per: "month", used: await store.sentSince(me.id, startOfMonthSgt()), limit: plan.requests, premium: isPremium(tier) };
}

/** null = may send; otherwise the message to show. The signing code (email, WhatsApp or SMS) is part of the request. */
export function blockReason(a: Allowance): string | null {
  if (a.admin) return null;
  if (a.live && a.limit === 0) return `Top up envelopes to send documents for signing (${ENVELOPE_TEXT}).`;
  if (a.per === "envelopes" && a.used >= (a.limit ?? 0)) return `You've used all your envelopes. Top up to keep sending (${ENVELOPE_TEXT}).`;
  if (a.per === "free" && a.used >= (a.limit ?? 0)) {
    return a.endsAt && Date.now() > Date.parse(a.endsAt)
      ? `Your free week has ended. Top up envelopes to keep sending (${ENVELOPE_TEXT}).`
      : `You've used your ${a.limit} free signing requests this week. Top up envelopes to keep sending (${ENVELOPE_TEXT}).`;
  }
  const cap = a.limit ?? FAIR_USE;
  if (a.used < cap) return null;
  if (!a.live) return `You've sent ${a.limit} requests today, the most for now while FD Sign is free. Please try again tomorrow.`;
  return a.limit === null
    ? "You've reached this month's fair-use limit. Please contact us and we'll help."
    : `You've used your ${a.limit} signing request${a.limit === 1 ? "" : "s"} this month. Upgrade for more, or send again from the 1st.`;
}
