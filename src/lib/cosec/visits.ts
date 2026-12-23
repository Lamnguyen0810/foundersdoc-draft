/**
 * 0434: when a client's own login opens its dashboard (supabase/194). Pure, so it can be tested.
 * A visit is an opening more than 30 minutes after the last. Slack is told the first time, and when the person
 * comes back after 6 hours or more without a new sign-in (a sign-in is already announced, lib/cosec/access.ts).
 */

export type VisitRow = { first_at: string; last_at: string; visits: number };
export type VisitStep = { write: false } | { write: true; visits: number; notify: "first" | "back" | null };

const MIN = 60_000;

export function visitStep(prev: VisitRow | null, now: number, signedInAt?: string | null): VisitStep {
  if (!prev) return { write: true, visits: 1, notify: "first" };
  const since = now - Date.parse(prev.last_at);
  if (!(since >= 0) || since < 5 * MIN) return { write: false }; /* opened a moment ago: nothing to write */
  const newVisit = since >= 30 * MIN;
  const freshSignIn = !!signedInAt && now - Date.parse(signedInAt) < 10 * MIN;
  return { write: true, visits: prev.visits + (newVisit ? 1 : 0), notify: since >= 360 * MIN && !freshSignIn ? "back" : null };
}

/** "Opened 23 Dec 2026, 16:45 · 3 visits" for the team's list. */
export function visitLine(v?: { last_at: string; visits: number } | null): string {
  if (!v) return "Not opened yet";
  const when = new Date(v.last_at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" });
  return `Last opened ${when} · ${v.visits} visit${v.visits === 1 ? "" : "s"}`;
}
