import type { CosecCompany, CosecRequest, CosecRequestStatus } from "./types";

/**
 * Requests (0370): a change the client wants done, tracked step by step
 * from the day it is received to the day it is filed. Pure.
 */

/** What clients usually ask for. The fee is quoted per request, so none is fixed here. */
export const REQUEST_KINDS = [
  "Appoint a director",
  "Director resignation",
  "Change of company secretary",
  "Share transfer",
  "Allotment of new shares",
  "Change of registered office",
  "Change of company name",
  "Change of financial year end",
  "Change of an officer's particulars",
  "Dividend declaration",
  "Buy a new ACRA Bizfile",
  "Other",
] as const;

export const REQUEST_STEPS: { status: CosecRequestStatus; label: string }[] = [
  { status: "received", label: "Received" },
  { status: "in_progress", label: "In progress" },
  { status: "signing", label: "With client for signing" },
  { status: "filed", label: "Completed" },
];

export const isOpen = (r: CosecRequest) => r.status !== "filed" && r.status !== "cancelled";
/** 0-based step a request is on; cancelled keeps the step it stopped before (shown greyed). */
export const stepOf = (r: CosecRequest) => Math.max(0, REQUEST_STEPS.findIndex((s) => s.status === r.status));
export const nextStepLabel = (r: CosecRequest) => (isOpen(r) ? REQUEST_STEPS[stepOf(r) + 1]?.label : undefined);

export function openRequests(c: CosecCompany): CosecRequest[] {
  return (c.data.requests ?? []).filter(isOpen).sort((a, b) => a.opened.localeCompare(b.opened));
}

/**
 * How long a request has been open, and how long since anything moved on it
 * (0372). Quiet for more than a week: it is flagged, so the client never has
 * to chase for an update.
 */
export const QUIET_DAYS = 7;
const gap = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));
export function requestAge(r: CosecRequest, today: string): { open: number; quiet: number; stale: boolean } {
  const open = gap(r.opened, r.closed ?? today);
  const quiet = isOpen(r) ? gap(r.updated ?? r.opened, today) : 0;
  return { open, quiet, stale: quiet > QUIET_DAYS };
}
