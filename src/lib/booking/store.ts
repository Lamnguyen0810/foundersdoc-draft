import "server-only";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { type Booking, type BookingSettings, type BookingType, type Busy, DEFAULT_SETTINGS } from "./core";

/**
 * Where FD Booking keeps its calls, settings and bookings (0393): the database (SQL 161), read and written by the
 * server with the service role. On a machine with no database (local preview) everything is kept in memory with
 * the six FD Consult calls, so the whole flow can be tried; it is gone on restart.
 */

export type Settings = BookingSettings & { ms_token_enc: string | null };
export type HoldArgs = {
  type: BookingType;
  start: number;
  name: string;
  email: string;
  company: string;
  queries: string;
  status: "held" | "confirmed";
  holdUntil: number | null;
};

export interface BookingStore {
  settings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  types(): Promise<BookingType[]>;
  saveType(id: string, patch: Partial<BookingType>): Promise<void>;
  busy(from: number, to: number, except?: string): Promise<Busy[]>;
  /** null when the time is taken */
  hold(a: HoldArgs): Promise<string | null>;
  /** false when the new time is taken */
  move(b: Booking, t: BookingType, start: number): Promise<boolean>;
  get(id: string): Promise<Booking | null>;
  bySession(session: string): Promise<Booking | null>;
  update(id: string, patch: Partial<Booking>): Promise<void>;
  /** for the admin page and the reminders: every booking that ends after `from` */
  list(from: number): Promise<Booking[]>;
}

const iso = (ms: number) => new Date(ms).toISOString();
const span = (t: BookingType, start: number) => ({ end: start + t.minutes * 60_000, busyUntil: start + (t.minutes + t.buffer_minutes) * 60_000 });
const active = (b: Booking, now: number) => b.status === "confirmed" || (b.status === "held" && !!b.hold_until && Date.parse(b.hold_until) > now);

/* ── the database ────────────────────────────────────────────────────── */

const TYPE_COLS = "id, slug, name, grp, minutes, price_cents, currency, queries, review, guidance, ideal, notice_hours, buffer_minutes, active, sort";
const SET_COLS = "hours, days_off, days_ahead, step_minutes, host_name, notify_email, video, video_link, pay_first, reminder_hours, ms_account, ms_token_enc, ms_error";

function dbStore(): BookingStore {
  const db = () => supabaseAdmin();
  const fail = (what: string, e: { message: string } | null) => {
    if (e) throw new Error(`FD Booking: ${what} failed: ${e.message}`);
  };
  return {
    async settings() {
      const r = await db().from("booking_settings").select(SET_COLS).eq("id", 1).maybeSingle();
      fail("reading the settings", r.error);
      return { ...DEFAULT_SETTINGS, ms_token_enc: null, ...((r.data ?? {}) as Partial<Settings>) } as Settings;
    },
    async saveSettings(patch) {
      const r = await db().from("booking_settings").upsert({ id: 1, ...patch, updated_at: new Date().toISOString() });
      fail("saving the settings", r.error);
    },
    async types() {
      const r = await db().from("booking_types").select(TYPE_COLS).order("sort");
      fail("reading the calls", r.error);
      return (r.data ?? []) as BookingType[];
    },
    async saveType(id, patch) {
      const r = await db().from("booking_types").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
      fail("saving the call", r.error);
    },
    async busy(from, to, except) {
      const r = await db()
        .from("bookings")
        .select("id, start_at, busy_until, status, hold_until")
        .in("status", ["held", "confirmed"])
        .lt("start_at", iso(to))
        .gt("busy_until", iso(from));
      fail("reading the bookings", r.error);
      const now = Date.now();
      return ((r.data ?? []) as Array<Pick<Booking, "id" | "start_at" | "busy_until" | "status" | "hold_until">>)
        .filter((b) => b.id !== except && (b.status === "confirmed" || (b.hold_until && Date.parse(b.hold_until) > now)))
        .map((b) => ({ start: Date.parse(b.start_at), end: Date.parse(b.busy_until) }));
    },
    async hold(a) {
      const { end, busyUntil } = span(a.type, a.start);
      const r = await db().rpc("booking_hold", {
        p_id: null,
        p_type: a.type.id,
        p_start: iso(a.start),
        p_end: iso(end),
        p_busy_until: iso(busyUntil),
        p_name: a.name,
        p_email: a.email,
        p_company: a.company || null,
        p_queries: a.queries || null,
        p_status: a.status,
        p_hold_until: a.holdUntil ? iso(a.holdUntil) : null,
        p_amount: a.type.price_cents,
        p_currency: a.type.currency,
      });
      fail("booking the time", r.error);
      return (r.data as string | null) ?? null;
    },
    async move(b, t, start) {
      const { end, busyUntil } = span(t, start);
      const r = await db().rpc("booking_hold", {
        p_id: b.id,
        p_type: t.id,
        p_start: iso(start),
        p_end: iso(end),
        p_busy_until: iso(busyUntil),
        p_name: b.name,
        p_email: b.email,
        p_company: b.company,
        p_queries: b.queries,
        p_status: "confirmed",
        p_hold_until: null,
        p_amount: b.amount_cents,
        p_currency: b.currency,
      });
      fail("moving the booking", r.error);
      return Boolean(r.data);
    },
    async get(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const r = await db().from("bookings").select("*").eq("id", id).maybeSingle();
      fail("reading the booking", r.error);
      return (r.data as Booking | null) ?? null;
    },
    async bySession(session) {
      const r = await db().from("bookings").select("*").eq("stripe_session", session).maybeSingle();
      fail("reading the booking", r.error);
      return (r.data as Booking | null) ?? null;
    },
    async update(id, patch) {
      const r = await db().from("bookings").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
      fail("saving the booking", r.error);
    },
    async list(from) {
      const r = await db().from("bookings").select("*").gt("end_at", iso(from)).order("start_at").limit(500);
      fail("reading the bookings", r.error);
      return (r.data ?? []) as Booking[];
    },
  };
}

/* ── the local preview: in memory ────────────────────────────────────── */

const SEED: Array<[string, string, BookingType["grp"], number, number, number, string, string, string, number]> = [
  ["consult-30", "30 min consult", "consult", 30, 30000, 3, "Standard", "Basic", "quick clarifications", 24],
  ["consult-45", "45 min consult", "consult", 45, 38000, 5, "Complex", "Moderate", "detailed matters", 24],
  ["consult-60", "60 min consult", "consult", 60, 49300, 8, "Transaction", "In-depth", "complex matters", 24],
  ["urgent-15", "15 min urgent consult", "urgent", 15, 8000, 3, "Standard", "Basic", "quick clarifications", 2],
  ["urgent-30", "30 min urgent consult", "urgent", 30, 38000, 5, "Complex", "Moderate", "detailed matters", 2],
  ["urgent-60", "60 min urgent consult", "urgent", 60, 60000, 8, "Transaction", "In-depth", "complex matters", 2],
];
type Mem = { settings: Settings; types: BookingType[]; bookings: Booking[] };
const g = globalThis as unknown as { __fdBooking?: Mem };
function mem(): Mem {
  return (g.__fdBooking ??= {
    settings: { ...DEFAULT_SETTINGS, ms_token_enc: null },
    types: SEED.map(([slug, name, grp, minutes, price_cents, queries, review, guidance, ideal, notice_hours], i) => ({
      id: `00000000-0000-4000-8000-00000000000${i + 1}`,
      slug,
      name,
      grp,
      minutes,
      price_cents,
      currency: "usd",
      queries,
      review,
      guidance,
      ideal,
      notice_hours,
      buffer_minutes: 15,
      active: true,
      sort: (i + 1) * 10,
    })),
    bookings: [],
  });
}

function memStore(): BookingStore {
  return {
    async settings() {
      return mem().settings;
    },
    async saveSettings(patch) {
      mem().settings = { ...mem().settings, ...patch };
    },
    async types() {
      return [...mem().types].sort((a, b) => a.sort - b.sort);
    },
    async saveType(id, patch) {
      const t = mem().types.find((x) => x.id === id);
      if (t) Object.assign(t, patch);
    },
    async busy(from, to, except) {
      const now = Date.now();
      return mem()
        .bookings.filter((b) => b.id !== except && active(b, now) && Date.parse(b.start_at) < to && Date.parse(b.busy_until) > from)
        .map((b) => ({ start: Date.parse(b.start_at), end: Date.parse(b.busy_until) }));
    },
    async hold(a) {
      const { end, busyUntil } = span(a.type, a.start);
      const clash = (await this.busy(a.start, busyUntil)).length > 0;
      if (clash) return null;
      const id = crypto.randomUUID();
      mem().bookings.push({
        id,
        type_id: a.type.id,
        start_at: iso(a.start),
        end_at: iso(end),
        busy_until: iso(busyUntil),
        name: a.name,
        email: a.email.toLowerCase(),
        company: a.company || null,
        queries: a.queries || null,
        status: a.status,
        hold_until: a.holdUntil ? iso(a.holdUntil) : null,
        amount_cents: a.type.price_cents,
        currency: a.type.currency,
        stripe_session: null,
        paid_at: null,
        refunded_at: null,
        join_url: null,
        ms_event_id: null,
        reminded: [],
        cancelled_at: null,
        cancelled_by: null,
        moved_from: null,
        created_at: new Date().toISOString(),
      });
      return id;
    },
    async move(b, t, start) {
      const { end, busyUntil } = span(t, start);
      if ((await this.busy(start, busyUntil, b.id)).length) return false;
      const x = mem().bookings.find((y) => y.id === b.id && y.status === "confirmed");
      if (!x) return false;
      Object.assign(x, { moved_from: x.start_at, start_at: iso(start), end_at: iso(end), busy_until: iso(busyUntil), reminded: [] });
      return true;
    },
    async get(id) {
      return mem().bookings.find((b) => b.id === id) ?? null;
    },
    async bySession(session) {
      return mem().bookings.find((b) => b.stripe_session === session) ?? null;
    },
    async update(id, patch) {
      const b = mem().bookings.find((x) => x.id === id);
      if (b) Object.assign(b, patch);
    },
    async list(from) {
      return mem()
        .bookings.filter((b) => Date.parse(b.end_at) > from)
        .sort((a, b) => a.start_at.localeCompare(b.start_at));
    },
  };
}

/** the database when it is set up; memory only on a machine with no database at all */
export function bookingStore(): BookingStore | null {
  if (!isSupabaseConfigured()) return memStore();
  return isAdminClientConfigured() ? dbStore() : null;
}
export const isPreview = () => !isSupabaseConfigured();
