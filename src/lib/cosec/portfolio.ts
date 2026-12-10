import { daysUntil, deadlinesFor, invoiceStatus, nextDeadline, type Deadline } from "./deadlines";
import { officerChecks } from "./checks";
import { openRequests } from "./requests";
import type { CosecCompany } from "./types";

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
  };
  return { rows, upcoming, totals };
}
