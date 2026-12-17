import { daysUntil, deadlinesFor, invoiceStatus, nextDeadline, type Deadline } from "./deadlines";
import { officerChecks } from "./checks";
import { REQUEST_STEPS, openRequests, requestAge, stepOf } from "./requests";
import type { CosecCompany } from "./types";
import { toBill, type ToBill } from "./billing";

/**
 * Every client at a glance, for the team's list (0368): what is overdue,
 * what falls due soon, what is waiting to be confirmed, and what is unpaid.
 * Pure.
 */

export type ClientRow = {
  company: CosecCompany;
  next?: Deadline;
  overdue: number;
  soon: number;
  check: number;
  /** Officer checks that fail (not "to confirm"). */
  officerIssues: number;
  openInvoices: number;
  overdueInvoices: number;
  outstanding: number;
  /** Open filings and requests where it is the client's move. */
  withClient: number;
  openRequests: number;
  /** 0411: invoices to issue (the retainer from 30 days before, completed requests with a fee) */
  toBill: ToBill[];
};

export type Upcoming = { company: CosecCompany; deadline: Deadline; days: number };

export function clientRow(c: CosecCompany, today: string): ClientRow {
  const d = deadlinesFor(c, today);
  const open = (c.data.invoices ?? []).filter((i) => invoiceStatus(i, today) !== "paid");
  return {
    company: c,
    next: nextDeadline(d),
    overdue: d.filter((x) => x.status === "overdue").length,
    soon: d.filter((x) => x.status === "soon").length,
    check: d.filter((x) => x.status === "check").length,
    officerIssues: officerChecks(c).filter((x) => x.ok === false).length,
    openInvoices: open.length,
    overdueInvoices: open.filter((i) => invoiceStatus(i, today) === "overdue").length,
    outstanding: open.reduce((n, i) => n + i.amount, 0),
    withClient: d.filter((x) => x.status !== "done" && x.waitingOn === "client").length + openRequests(c).filter((r) => r.waitingOn === "client").length,
    openRequests: openRequests(c).length,
    toBill: toBill(c, today),
  };
}

export function portfolio(companies: CosecCompany[], today: string, withinDays = 60) {
  const rows = companies.map((c) => clientRow(c, today)).sort((a, b) => (a.next?.due ?? "9999").localeCompare(b.next?.due ?? "9999") || a.company.name.localeCompare(b.company.name));
  const upcoming: Upcoming[] = companies
    .flatMap((c) => deadlinesFor(c, today).filter((d) => d.status === "overdue" || d.status === "check" || ((d.status === "soon" || d.status === "later") && daysUntil(d.due, today) <= withinDays)).map((deadline) => ({ company: c, deadline, days: daysUntil(deadline.due, today) })))
    .sort((a, b) => a.deadline.due.localeCompare(b.deadline.due));
  const totals = {
    clients: rows.length,
    overdue: rows.reduce((n, r) => n + r.overdue, 0),
    soon: rows.reduce((n, r) => n + r.soon, 0),
    check: rows.reduce((n, r) => n + r.check, 0),
    outstanding: rows.reduce((n, r) => n + r.outstanding, 0),
    overdueInvoices: rows.reduce((n, r) => n + r.overdueInvoices, 0),
    withClient: rows.reduce((n, r) => n + r.withClient, 0),
    openRequests: rows.reduce((n, r) => n + r.openRequests, 0),
    toBill: rows.reduce((n, r) => n + r.toBill.length, 0),
    toBillLate: rows.reduce((n, r) => n + r.toBill.filter((b) => b.state === "late").length, 0),
    toBillAmount: rows.reduce((n, r) => n + r.toBill.reduce((m, b) => m + (b.amount ?? 0), 0), 0),
  };
  /* 0411: every invoice to issue, across clients, oldest first */
  const bills = rows.flatMap((r) => r.toBill.map((bill) => ({ company: r.company, bill }))).sort((a, b) => a.bill.date.localeCompare(b.bill.date));
  return { rows, upcoming, totals, bills };
}

/**
 * The figures behind the three small charts on the team's list (0372):
 * open filings by the month they fall due (the next 12 months, with what is
 * already late in front), open requests by step, and this year's invoices.
 * Pure.
 */
export type Glance = {
  months: { key: string; label: string; year: string; fd: number; client: number }[];
  late: { fd: number; client: number };
  steps: { label: string; n: number }[];
  quietRequests: number;
  invoices: { paidYear: number; due: number; overdue: number; year: string };
};

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function glance(companies: CosecCompany[], today: string): Glance {
  const y0 = Number(today.slice(0, 4));
  const m0 = Number(today.slice(5, 7)) - 1;
  const months = Array.from({ length: 12 }, (_, k) => {
    const d = new Date(Date.UTC(y0, m0 + k, 1));
    return { key: d.toISOString().slice(0, 7), label: MON[d.getUTCMonth()], year: String(d.getUTCFullYear()), fd: 0, client: 0 };
  });
  const byKey = new Map(months.map((m) => [m.key, m]));
  const late = { fd: 0, client: 0 };
  const steps = REQUEST_STEPS.slice(0, 3).map((s) => ({ label: s.label, n: 0 }));
  const year = today.slice(0, 4);
  const invoices = { paidYear: 0, due: 0, overdue: 0, year };
  let quietRequests = 0;
  for (const c of companies) {
    for (const d of deadlinesFor(c, today)) {
      if (d.status === "done" || d.status === "check") continue;
      const slot = d.status === "overdue" ? late : byKey.get(d.due.slice(0, 7));
      if (slot) slot[d.waitingOn] += 1;
    }
    for (const r of openRequests(c)) {
      steps[Math.min(2, stepOf(r))].n += 1;
      if (requestAge(r, today).stale) quietRequests += 1;
    }
    for (const i of c.data.invoices ?? []) {
      const st = invoiceStatus(i, today);
      if (st === "paid") {
        if (i.paid?.startsWith(year)) invoices.paidYear += i.amount;
      } else invoices[st] += i.amount;
    }
  }
  return { months, late, steps, quietRequests, invoices };
}
