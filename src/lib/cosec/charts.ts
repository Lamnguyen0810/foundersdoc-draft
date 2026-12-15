import { invoiceStatus, type Deadline } from "./deadlines";
import { heldBase } from "./shares";
import type { CosecCompany } from "./types";

/**
 * The figures behind the charts on a client's Overview (0373): how far each
 * financial year's filings have got, who owns the company, and where its
 * invoices stand. Pure.
 */

export type YearProgress = { fye: string; label: string; done: number; total: number; next?: Deadline };

/** Each financial year's filings: how many are done (or not required) of how many. Newest last. */
export function filingProgress(deadlines: Deadline[]): YearProgress[] {
  const years = Array.from(new Set(deadlines.map((d) => d.fye))).sort();
  return years.map((fye) => {
    const rows = deadlines.filter((d) => d.fye === fye);
    return { fye, label: `FY${fye.slice(0, 4)}`, done: rows.filter((d) => d.status === "done").length, total: rows.length, next: rows.find((d) => d.status !== "done") };
  });
}
/** The year to show first: the earliest with something still open, else the latest. */
export const currentYear = (years: YearProgress[]) => years.find((y) => y.done < y.total) ?? years[years.length - 1];

export type Slice = { name: string; shares: number; pct: number; other?: boolean };

/** Shareholders, largest first: the top `keep`, then everyone else as "Others". Percentages of the issued shares. */
export function ownership(c: CosecCompany, keep = 5): Slice[] {
  const holders = [...(c.data.shareholders ?? [])].sort((a, b) => b.shares - a.shares);
  const total = heldBase(c) || holders.reduce((n, h) => n + h.shares, 0);
  if (!holders.length || !total) return [];
  const pct = (n: number) => Math.round((n / total) * 1000) / 10;
  const top = holders.slice(0, keep).map((h) => ({ name: h.name, shares: h.shares, pct: pct(h.shares) }));
  const rest = holders.slice(keep).reduce((n, h) => n + h.shares, 0);
  return rest ? [...top, { name: `Others (${holders.length - keep})`, shares: rest, pct: pct(rest), other: true }] : top;
}

export function billing(c: CosecCompany, today: string) {
  const year = today.slice(0, 4);
  const out = { year, paidYear: 0, due: 0, overdue: 0, open: 0 };
  for (const i of c.data.invoices ?? []) {
    const st = invoiceStatus(i, today);
    if (st === "paid") {
      if (i.paid?.startsWith(year)) out.paidYear += i.amount;
    } else {
      out[st] += i.amount;
      out.open += 1;
    }
  }
  return out;
}
