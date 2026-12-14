import { deadlinesFor } from "./deadlines";
import type { CosecCompany, CosecData } from "./types";

/**
 * Making your own dashboard by signing up (0375; Rachel, 11 Dec 2026). Pure:
 * what the sign-up form sends is checked here, and again by the database
 * (supabase/159), which is also what keeps sign-up locked until it is opened.
 */

export type StartInput = { name: string; fye: string; uen?: string; incorporated?: string; companyType?: string; registeredOffice?: string; data: CosecData };

const FYE = /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

/** What only Founders Doc sets is never taken from a sign-up: invoices, the retainer, the email settings. */
export function ownData(data: unknown, today: string): CosecData {
  const d = (data && typeof data === "object" && !Array.isArray(data) ? { ...(data as CosecData) } : {}) as CosecData;
  delete d.invoices;
  delete d.retainer;
  delete d.clientEmails;
  delete d.esopCard;
  delete d.shortName;
  delete d.requests;
  delete d.trackFrom;
  /* Files are added after sign-up, from the dashboard: nothing points into storage yet. */
  d.documents = (d.documents ?? []).filter((x) => !x.path && !x.emailId && !x.teamOnly).slice(0, 20);
  d.history = [{ date: today, text: "Dashboard created" }];
  return d;
}

export function checkStart(x: unknown, today: string): { ok: true; input: StartInput } | { ok: false; error: string } {
  const c = x as (Partial<StartInput> & { agree?: unknown }) | null;
  if (!c || typeof c !== "object") return { ok: false, error: "Nothing to save." };
  const name = text(c.name, 160);
  if (!name || name.length < 2) return { ok: false, error: "Add your company's name." };
  if (typeof c.fye !== "string" || !FYE.test(c.fye)) return { ok: false, error: "Choose the financial year end." };
  if (c.incorporated && !(typeof c.incorporated === "string" && DATE.test(c.incorporated) && c.incorporated <= today)) return { ok: false, error: "The date of incorporation is not a past date." };
  const uen = text(c.uen, 20)?.toUpperCase();
  if (uen && !/^[0-9A-Z]{8,12}$/.test(uen)) return { ok: false, error: "The UEN is 9 or 10 letters and numbers, as on your Bizfile." };
  if (c.agree !== true) return { ok: false, error: "Please tick the box to confirm you have read the note." };
  const data = ownData(c.data, today);
  if (JSON.stringify(data).length > 200_000) return { ok: false, error: "The file is too large." };
  return { ok: true, input: firstDay({ name, fye: c.fye, uen, incorporated: c.incorporated || undefined, companyType: text(c.companyType, 160), registeredOffice: text(c.registeredOffice, 300), data }, today) };
}

/**
 * A fair first day. The record starts at the last financial year that has
 * closed, not at incorporation, so an older company is not met by years of
 * "overdue". And what that year shows as past due is marked "To confirm"
 * instead: we do not know whether it was filed, so we do not say it was not.
 */
export function firstDay(i: StartInput, today: string): StartInput {
  const [mm, dd] = i.fye.split("-").map(Number);
  const y = Number(today.slice(0, 4));
  const at = (year: number) => new Date(Date.UTC(year, mm - 1, dd)).toISOString().slice(0, 10);
  const lastClosed = at(y) <= today ? at(y) : at(y - 1);
  const trackFrom = at(Number(lastClosed.slice(0, 4)) - 1);
  const data: CosecData = { ...i.data, trackFrom };
  const probe = { slug: "x", name: i.name, fye: i.fye, incorporated: i.incorporated, data } as CosecCompany;
  const unsure = deadlinesFor(probe, today).filter((d) => d.status === "overdue");
  data.filings = [...(data.filings ?? []), ...unsure.map((d) => ({ fye: d.fye, kind: d.kind, check: true, note: "Mark this done if it has been filed." }))];
  return { ...i, data };
}

/** The page address the preview gives a new dashboard (the database makes its own). */
export const previewSlug = (name: string, n: number) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "company"}-${String(n).padStart(5, "0")}`;

export const startCompany = (i: StartInput, slug: string, ownerId: string): CosecCompany => ({ slug, name: i.name, uen: i.uen, incorporated: i.incorporated, companyType: i.companyType, registeredOffice: i.registeredOffice, fye: i.fye, status: "Live", data: i.data, managed: "self", ownerId });
