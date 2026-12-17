import { daysUntil } from "./deadlines";
import type { CosecCompany } from "./types";

/**
 * 0411 (Rachel, 17 Dec 2026: "One thing I would like to implement for us is knowing when to bill them"):
 * what Founders Doc should invoice a client, and when. Pure.
 *  - The annual retainer: from 30 days before its next billing date until an invoice for it is issued.
 *  - A request with a fee that is completed but not yet invoiced.
 * Only Founders Doc's own fees. What the secretary charges Founders Doc is never kept here.
 */

export const BILL_AHEAD_DAYS = 30;

export type ToBill = {
  kind: "retainer" | "request";
  label: string;
  /** S$, when known (no GST shown) */
  amount?: number;
  /** the retainer's billing date, or the day the request was completed */
  date: string;
  /** late: the retainer's date has passed; soon: within 30 days; now: work done, bill it */
  state: "late" | "soon" | "now";
  requestId?: string;
};

const minusDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
export const plusYear = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y + 1, m - 1, d));
  /* 29 Feb → 28 Feb */
  if (t.getUTCMonth() !== m - 1) t.setUTCDate(0);
  return t.toISOString().slice(0, 10);
};

/** an invoice issued for this retainer round: from 45 days before its billing date, described as a retainer or renewal */
export function retainerBilled(c: CosecCompany, nextBilling: string): boolean {
  const from = minusDays(nextBilling, 45);
  return (c.data.invoices ?? []).some((i) => i.issued >= from && /retainer|renew/i.test(i.description));
}

export function toBill(c: CosecCompany, today: string): ToBill[] {
  const out: ToBill[] = [];
  const r = c.data.retainer;
  if (r?.nextBilling && daysUntil(r.nextBilling, today) <= BILL_AHEAD_DAYS && !retainerBilled(c, r.nextBilling)) {
    out.push({ kind: "retainer", label: `Annual retainer${r.period ? ` (${r.period})` : ""}`, amount: r.fee, date: r.nextBilling, state: r.nextBilling < today ? "late" : "soon" });
  }
  for (const q of c.data.requests ?? []) {
    if (q.status === "filed" && q.fee && q.fee > 0 && !q.invoice) out.push({ kind: "request", label: q.title, amount: q.fee, date: q.closed ?? q.updated ?? q.opened, state: "now", requestId: q.id });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
