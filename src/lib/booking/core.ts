/**
 * FD Booking (0393): our own call booking, in place of Calendly (Rachel, 14 Dec 2026). Pure, so every rule can be
 * read and tested in one place: which times are free, when a booking can still be moved or cancelled, how money
 * and times are written.
 *
 * Times: everything is stored as an instant (UTC). Hours and dates are Singapore time, which has no summer time,
 * so it is always UTC+8.
 */

export const TZ_OFFSET_MIN = 8 * 60;
export const TZ_LABEL = "Singapore time (GMT+8)";

export type BookingType = {
  id: string;
  slug: string;
  name: string;
  grp: "consult" | "urgent" | "other";
  minutes: number;
  price_cents: number;
  currency: string;
  queries: number | null;
  review: string | null;
  guidance: string | null;
  ideal: string | null;
  notice_hours: number;
  buffer_minutes: number;
  active: boolean;
  sort: number;
};

/** ISO weekday ("1" = Monday … "7" = Sunday) → open hours as ["HH:MM", "HH:MM"] pairs */
export type Hours = Record<string, Array<[string, string]>>;

export type BookingSettings = {
  hours: Hours;
  days_off: string[];
  days_ahead: number;
  step_minutes: number;
  host_name: string;
  notify_email: string | null;
  video: "teams" | "link" | "later";
  video_link: string | null;
  pay_first: boolean;
  reminder_hours: number[];
  ms_account: string | null;
  ms_error: string | null;
};

export type BookingStatus = "held" | "confirmed" | "cancelled" | "expired";

export type Booking = {
  id: string;
  type_id: string;
  start_at: string;
  end_at: string;
  busy_until: string;
  name: string;
  email: string;
  company: string | null;
  queries: string | null;
  status: BookingStatus;
  hold_until: string | null;
  amount_cents: number;
  currency: string;
  stripe_session: string | null;
  paid_at: string | null;
  refunded_at: string | null;
  join_url: string | null;
  ms_event_id: string | null;
  reminded: number[];
  cancelled_at: string | null;
  cancelled_by: string | null;
  moved_from: string | null;
  created_at: string;
};

export const DEFAULT_SETTINGS: BookingSettings = {
  hours: { "1": [["09:00", "18:00"]], "2": [["09:00", "18:00"]], "3": [["09:00", "18:00"]], "4": [["09:00", "18:00"]], "5": [["09:00", "18:00"]] },
  days_off: [],
  days_ahead: 30,
  step_minutes: 30,
  host_name: "Founders Doc",
  notify_email: null,
  video: "later",
  video_link: null,
  pay_first: true,
  reminder_hours: [24, 1],
  ms_account: null,
  ms_error: null,
};

/** How long a time is kept for someone while they pay on Stripe's page (Stripe's own page lasts at least 30 minutes). */
export const HOLD_MINUTES = 35;

/* ── Singapore dates and times ───────────────────────────────────────── */

const pad = (n: number) => String(n).padStart(2, "0");
/** the Singapore calendar date of an instant: "2026-12-15" */
export const sgDate = (ms: number) => new Date(ms + TZ_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
/** the Singapore clock time of an instant: "09:30" */
export const sgTime = (ms: number) => new Date(ms + TZ_OFFSET_MIN * 60_000).toISOString().slice(11, 16);
/** a Singapore date and clock time as an instant */
export const sgInstant = (date: string, hm: string) => Date.parse(`${date}T${hm}:00.000Z`) - TZ_OFFSET_MIN * 60_000;
/** ISO weekday of a calendar date: 1 = Monday … 7 = Sunday */
export const isoDay = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
};
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Tuesday 15 December 2026" */
export const longDate = (date: string) => `${DAYS[isoDay(date)]} ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
/** "9:30am" */
export const clock = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${pad(m)}` : ""}${h < 12 ? "am" : "pm"}`;
};
/** "Tuesday 15 December 2026, 9:30am to 10:00am (Singapore time, GMT+8)" */
export function when(startIso: string, endIso: string): string {
  const s = Date.parse(startIso);
  const e = Date.parse(endIso);
  return `${longDate(sgDate(s))}, ${clock(sgTime(s))} to ${clock(sgTime(e))} (Singapore time, GMT+8)`;
}

/** "US$300" or "S$1,280" (no cents when there are none) */
export function money(cents: number, currency: string): string {
  const c = currency.toLowerCase();
  const sym = c === "usd" ? "US$" : c === "sgd" ? "S$" : `${c.toUpperCase()} `;
  const n = cents / 100;
  return `${sym}${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/* ── free times ──────────────────────────────────────────────────────── */

export type Busy = { start: number; end: number };
export type Slot = { start: string; label: string };
export type Day = { date: string; slots: Slot[] };

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** the open windows of one date as instants: none on a day off or a closed weekday */
export function windows(s: Pick<BookingSettings, "hours" | "days_off">, date: string): Busy[] {
  if (s.days_off.includes(date)) return [];
  return (s.hours[String(isoDay(date))] ?? [])
    .filter(([a, b]) => HM.test(a) && HM.test(b) && a < b)
    .map(([a, b]) => ({ start: sgInstant(date, a), end: sgInstant(date, b) }));
}

/**
 * Every time this call can start on each date from `from`, for `days` dates:
 * inside the open hours, at least `notice_hours` from now, within `days_ahead`, and clear of every busy time
 * (other bookings with the gap after them, and the host's own calendar). The call and its gap must fit before
 * the next busy time; the call itself must end inside the open hours.
 */
export function freeDays(
  s: Pick<BookingSettings, "hours" | "days_off" | "days_ahead" | "step_minutes">,
  t: Pick<BookingType, "minutes" | "notice_hours" | "buffer_minutes">,
  busy: Busy[],
  now: number,
  from: string,
  days: number,
): Day[] {
  const today = sgDate(now);
  const last = addDays(today, s.days_ahead);
  const earliest = now + t.notice_hours * 3_600_000;
  const step = s.step_minutes * 60_000;
  const len = t.minutes * 60_000;
  const gap = t.buffer_minutes * 60_000;
  const out: Day[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const slots: Slot[] = [];
    if (date >= today && date <= last) {
      for (const w of windows(s, date)) {
        for (let at = w.start; at + len <= w.end; at += step) {
          if (at < earliest) continue;
          const clash = busy.some((b) => at < b.end && at + len + gap > b.start);
          if (!clash) slots.push({ start: new Date(at).toISOString(), label: clock(sgTime(at)) });
        }
      }
    }
    out.push({ date, slots });
  }
  return out;
}

/** Is this exact start time one of the free times? Checked again on the server when someone books. */
export function isFree(
  s: Pick<BookingSettings, "hours" | "days_off" | "days_ahead" | "step_minutes">,
  t: Pick<BookingType, "minutes" | "notice_hours" | "buffer_minutes">,
  busy: Busy[],
  now: number,
  startIso: string,
): boolean {
  const at = Date.parse(startIso);
  if (!Number.isFinite(at)) return false;
  const date = sgDate(at);
  return freeDays(s, t, busy, now, date, 1)[0].slots.some((x) => Date.parse(x.start) === at);
}

/* ── moving and cancelling: at least 1 Business Day in advance ───────── */

/** a Business Day: Monday to Friday, and not a day off */
export const isBusinessDay = (date: string, daysOff: string[]) => isoDay(date) <= 5 && !daysOff.includes(date);

/**
 * The last moment a booking can still be moved or cancelled: the same clock time on the Business Day before the
 * call's date (a Monday 10am call: the Friday before, 10am). "If parties wish to reschedule the call, please inform
 * us at least 1 Business Day in advance, failing which the booking will be cancelled and is non-refundable."
 */
export function changeDeadline(startIso: string, daysOff: string[]): number {
  const at = Date.parse(startIso);
  let d = addDays(sgDate(at), -1);
  while (!isBusinessDay(d, daysOff)) d = addDays(d, -1);
  return sgInstant(d, sgTime(at));
}
export const canChange = (startIso: string, now: number, daysOff: string[]) => now < changeDeadline(startIso, daysOff);

/* ── checks on what a visitor sends ──────────────────────────────────── */

export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export type Details = { name: string; email: string; company: string; queries: string };

export function cleanDetails(b: Record<string, unknown>): Details | string {
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const name = str(b.name, 120);
  const email = str(b.email, 200).toLowerCase();
  const company = str(b.company, 160);
  const queries = typeof b.queries === "string" ? b.queries.trim().slice(0, 4000) : "";
  if (!name) return "Please give your name.";
  if (!EMAIL.test(email)) return "Please give a valid email address.";
  return { name, email, company, queries };
}

/** Hours as the admin page edits them: "09:00-12:00, 13:00-18:00" per weekday. */
export function parseHours(lines: Record<string, string>): Hours | string {
  const out: Hours = {};
  for (const [day, text] of Object.entries(lines)) {
    if (!/^[1-7]$/.test(day)) continue;
    const parts = text.split(",").map((x) => x.trim()).filter(Boolean);
    const pairs: Array<[string, string]> = [];
    for (const p of parts) {
      const m = /^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/.exec(p);
      if (!m) return `${DAYS[Number(day)]}: write the hours like 09:00-18:00.`;
      const a = `${pad(Number(m[1]))}:${m[2]}`;
      const b = `${pad(Number(m[3]))}:${m[4]}`;
      if (!HM.test(a) || !HM.test(b) || a >= b) return `${DAYS[Number(day)]}: ${p} is not a valid time range.`;
      pairs.push([a, b]);
    }
    if (pairs.length) out[day] = pairs.sort((x, y) => x[0].localeCompare(y[0]));
  }
  return out;
}
export const hoursText = (h: Hours, day: string) => (h[day] ?? []).map(([a, b]) => `${a}-${b}`).join(", ");
export const DAY_NAMES = DAYS;

/* ── reminders ───────────────────────────────────────────────────────── */

/**
 * Which reminder to send now, if any: the nearest one whose time has come and that has not been sent. A reminder
 * whose time had already passed when the call was booked is not sent (they have just had the confirmation).
 * `reminded` then gets this one and every earlier one, so a late run never sends two at once.
 */
export function dueReminder(startIso: string, createdIso: string, now: number, hours: number[], reminded: number[]): { send: number; mark: number[] } | null {
  const start = Date.parse(startIso);
  if (now >= start) return null;
  const due = [...hours].filter((h) => h > 0 && now >= start - h * 3_600_000).sort((a, b) => a - b);
  if (!due.length) return null;
  const h = due[0];
  if (reminded.includes(h)) return null;
  const mark = due.filter((x) => !reminded.includes(x));
  if (Date.parse(createdIso) > start - h * 3_600_000) return { send: 0, mark };
  return { send: h, mark };
}
