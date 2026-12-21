import type { CosecCompany, CosecDeadlineKind, CosecFiling, CosecParty } from "./types";

/**
 * A company's deadlines, worked out from its financial year end (0364).
 *
 *   AGM            within 6 months after the FYE (private company):
 *                  s 175(1)(b) Companies Act 1967
 *   Annual return  within 7 months after the FYE (not listed):
 *                  s 197(1)(b) Companies Act 1967
 *   ECI            within 3 months after the FYE (IRAS; some companies are
 *                  exempt — the team confirms)
 *   Form C-S / C   30 November of the Year of Assessment (the FYE's
 *                  calendar year + 1) (IRAS)
 *
 * Read on Singapore Statutes Online (via the firm's statute tool) on
 * 10 Dec 2026; the tax dates are IRAS practice, to be confirmed by the team.
 * Pure: dates in, deadlines out, so it is tested without a database.
 */

export type DeadlineStatus = "done" | "check" | "overdue" | "soon" | "later";

export type Deadline = {
  kind: CosecDeadlineKind;
  title: string;
  /** The financial year it belongs to, by its end date. */
  fye: string;
  due: string;
  rule: string;
  status: DeadlineStatus;
  done?: string;
  notRequired?: boolean;
  /** Whose move it is while open: the client's or Founders Doc's (the default). */
  waitingOn: CosecParty;
  ref?: string;
  note?: string;
  /** Not required under the company's filing rules (Settings), not marked by hand. */
  byRule?: boolean;
  /** The date before an extension of time moved it. */
  wasDue?: string;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** The last day of the month `months` after `d`'s month (FYE + n months). */
function monthEnd(d: Date, months: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0));
}
const days = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);

/** 0421: the four deadlines of one financial year, from its end date ("2027-06-30"). Used by the dashboard and the
 *  public FD Cosec page's calculator, so both give the same dates. */
export function deadlineDates(fye: string): { kind: CosecDeadlineKind; title: string; due: string; rule: string }[] {
  const end = new Date(`${fye}T00:00:00Z`);
  const ya = end.getUTCFullYear() + 1;
  const fy = `FY${end.getUTCFullYear()}`;
  return [
    { kind: "eci", title: `Estimated chargeable income (ECI) – ${fy}`, due: iso(monthEnd(end, 3)), rule: "Within 3 months of the FYE (IRAS)" },
    { kind: "agm", title: `AGM – ${fy}`, due: iso(monthEnd(end, 6)), rule: "Within 6 months of the FYE (s 175 Companies Act)" },
    { kind: "ar", title: `Annual return – ${fy}`, due: iso(monthEnd(end, 7)), rule: "Within 7 months of the FYE (s 197 Companies Act)" },
    { kind: "tax", title: `Form C-S / C – YA${ya}`, due: `${ya}-11-30`, rule: `30 Nov of YA${ya} (IRAS)` },
  ];
}

/**
 * The FYEs from the first one after incorporation up to `upTo` (inclusive of the next one).
 * 0375: a file may say where its record starts (`data.trackFrom`), so a company that
 * signs up years after it was incorporated is not shown every past year as overdue.
 */
export function fyes(c: Pick<CosecCompany, "fye" | "incorporated"> & { data?: { trackFrom?: string } }, today: string): string[] {
  const [mm, dd] = c.fye.split("-").map(Number);
  const from = c.data?.trackFrom;
  const start = from && (!c.incorporated || from > c.incorporated) ? from : (c.incorporated ?? today);
  const out: string[] = [];
  let y = Number(start.slice(0, 4));
  for (let k = 0; k < 40; k++, y++) {
    const f = iso(new Date(Date.UTC(y, mm - 1, dd)));
    if (f <= start) continue;
    out.push(f);
    if (f > today) break;
  }
  return out;
}

export function deadlinesFor(c: CosecCompany, today: string, soonDays = 30): Deadline[] {
  const filings = c.data.filings ?? [];
  const doneOf = (fye: string, kind: CosecDeadlineKind): CosecFiling | undefined => filings.find((f) => f.fye === fye && f.kind === kind && f.done);
  const out: Deadline[] = [];
  for (const fye of fyes(c, today)) {
    const rows = deadlineDates(fye);
    for (const base of rows) {
      const entry0 = filings.find((f) => f.fye === fye && f.kind === base.kind);
      /* An extension of time moves the due date (never earlier). */
      const ext = entry0?.extendedTo && /^\d{4}-\d{2}-\d{2}$/.test(entry0.extendedTo) && entry0.extendedTo > base.due ? entry0.extendedTo : undefined;
      const r = ext ? { ...base, due: ext, rule: `${base.rule} · extended` } : base;
      const d = doneOf(fye, r.kind);
      /* The company's standing rules: no AGM (s 175A), no ECI (IRAS waiver). */
      const ruled = !d && ((r.kind === "agm" && c.data.rules?.noAgm) || (r.kind === "eci" && c.data.rules?.noEci));
      if (ruled) {
        out.push({ ...r, fye, status: "done", notRequired: true, byRule: true, waitingOn: "fd", note: r.kind === "agm" ? "No AGM held (s 175A Companies Act)" : "No ECI filed (IRAS waiver)" });
        continue;
      }
      const check = filings.some((f) => f.fye === fye && f.kind === r.kind && f.check && !f.done);
      const left = days(r.due, today);
      const status: DeadlineStatus = d ? "done" : check ? "check" : left < 0 ? "overdue" : left <= soonDays ? "soon" : "later";
      const entry = filings.find((f) => f.fye === fye && f.kind === r.kind);
      out.push({ ...r, fye, status, done: d?.done, notRequired: d?.notRequired || undefined, waitingOn: entry?.waitingOn ?? "fd", ref: d?.ref, note: entry?.note, wasDue: ext ? base.due : undefined });
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

/**
 * 0394 (Rachel, 15 Dec 2026: a client's dashboard must be factually correct). "To confirm" is the team's own
 * note that we do not yet know whether a filing was made. A client never sees it: not as a to-do, not as the
 * next deadline, not in a count or a search. What is not proven is left out, never guessed. The team, and the
 * owner of a dashboard they keep themselves (who sets the flag), still see it.
 */
export const forViewer = (list: Deadline[], seesChecks: boolean): Deadline[] => (seesChecks ? list : list.filter((d) => d.status !== "check"));

/** The next deadline not yet done. */
export const nextDeadline = (list: Deadline[]) => list.find((d) => d.status !== "done" && d.status !== "check");

/** Days from `today` to `iso` (negative: in the past). */
export const daysUntil = (iso: string, today: string) => days(iso, today);

export function invoiceStatus(inv: { due: string; paid?: string; paidUndated?: boolean }, today: string): "paid" | "due" | "overdue" {
  if (inv.paid || inv.paidUndated) return "paid";
  return inv.due < today ? "overdue" : "due";
}

/**
 * One financial year as a line of steps (0370): the year end, then each
 * filing in date order. The year shown is the one with the next open filing
 * (or the latest year when everything is done).
 */
export type YearStep = { key: string; label: string; date: string; state: "past" | "done" | "overdue" | "soon" | "check" | "later"; deadline?: Deadline };
export function yearTimeline(list: Deadline[], today: string): { fye: string; steps: YearStep[] } | null {
  if (!list.length) return null;
  const open = list.find((d) => d.status !== "done");
  const fye = open?.fye ?? list[list.length - 1].fye;
  const short: Record<CosecDeadlineKind, string> = { eci: "ECI", agm: "AGM", ar: "Annual return", tax: "Form C-S / C", renewal: "Renewal" };
  const steps: YearStep[] = [
    { key: "fye", label: "Year end", date: fye, state: fye <= today ? "past" : "later" },
    ...list.filter((d) => d.fye === fye).map((d): YearStep => ({ key: d.kind, label: short[d.kind], date: d.due, state: d.status, deadline: d })),
  ];
  return { fye, steps };
}
