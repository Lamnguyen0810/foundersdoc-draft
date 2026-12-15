import "server-only";
import { okSecret, sign, verify } from "@/lib/onpoint/seal";
import { sendEmail } from "@/lib/sign/notify";
import { teamNotice } from "@/lib/sign/slack";
import { isStripeConfigured, stripe } from "@/lib/billing/stripe";
import { type Booking, type BookingType, type Day, HOLD_MINUTES, addDays, canChange, changeDeadline, cleanDetails, dueReminder, freeDays, isFree, sgDate, when } from "./core";
import { bookedEmail, cancelledEmail, movedEmail, reminderEmail, teamLine, type Links, type Mail } from "./emails";
import { bookingIcs } from "./ics";
import { outlookAdd, outlookBusy, outlookCancel, outlookMove } from "./outlook";
import { type BookingStore, bookingStore, isPreview } from "./store";

/**
 * FD Booking on the server (0393): free times, booking and paying, moving and cancelling, reminders, and telling
 * the team. Every rule lives in core.ts; this file only fetches, checks again and saves.
 *
 * - A visitor's link to their booking ("Move or cancel") is a signed token holding the booking's id, made with
 *   BOOKING_TOKEN_KEY (or OnPoint's ONPOINT_TOKEN_KEY, already set): it cannot be guessed or changed.
 * - Paying is on Stripe's own page; this server never sees a card. The price comes from the call on the server,
 *   never from the browser. The time is held for HOLD_MINUTES while they pay; a paid booking is confirmed by the
 *   Stripe webhook, or when they come back to /book/done, whichever is first (both are safe to repeat).
 * - Refunds are never automatic: a cancelled paid booking is flagged "refund due" and an admin presses Refund.
 * - Emails go through the same Zap as our other client emails (SIGN_HOOK_URL). The team hears about each booking in
 *   BOOKING_SLACK_CHANNEL (if set) and at the notice address on the admin page.
 */

export class BookingError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** the Zap path our client emails already take (To / Subject / Html), so nothing new to set up in Zapier */
const EMAIL_KIND = "esop_access";

export function needStore(): BookingStore {
  const s = bookingStore();
  if (!s) throw new BookingError("Booking is not set up yet (SUPABASE_SECRET_KEY).", 503);
  return s;
}
function key(): string {
  const k = process.env.BOOKING_TOKEN_KEY?.trim() || process.env.ONPOINT_TOKEN_KEY?.trim() || "";
  if (okSecret(k)) return k;
  if (isPreview()) return "local-preview-only-key-not-for-production-use-0393";
  throw new BookingError("Booking is not set up yet (BOOKING_TOKEN_KEY).", 503);
}
export const manageToken = (id: string) => sign({ k: "booking", b: id }, key());
export function readToken(t: string | null | undefined): string | null {
  const p = verify<{ k: string; b: string }>(t, key());
  return p && p.k === "booking" && typeof p.b === "string" ? p.b : null;
}
export function links(b: Booking, origin: string): Links {
  const t = manageToken(b.id);
  return { manage: `${origin}/book/manage/${t}`, ics: `${origin}/api/booking/ics?t=${encodeURIComponent(t)}`, site: origin };
}

/* ── preview: the emails and notices, kept to look at on the admin page ── */

type Sent = { at: string; to: string; subject: string; html: string };
const g = globalThis as unknown as { __fdBookingSent?: Sent[] };
export const previewSent = () => (g.__fdBookingSent ??= []);

async function mail(to: string, name: string, m: Mail, link: string): Promise<boolean> {
  if (isPreview()) {
    previewSent().unshift({ at: new Date().toISOString(), to, subject: m.subject, html: m.html });
    return true;
  }
  return sendEmail({ kind: EMAIL_KIND, to, name, subject: m.subject, html: m.html, text: m.text, link }).catch(() => false);
}
async function tellTeam(store: BookingStore, line: string) {
  const channel = process.env.BOOKING_SLACK_CHANNEL?.trim();
  if (isPreview()) {
    previewSent().unshift({ at: new Date().toISOString(), to: "Slack", subject: line, html: "" });
    return;
  }
  if (channel) await teamNotice(line, channel).catch(() => false);
  const s = await store.settings();
  if (s.notify_email)
    await sendEmail({ kind: EMAIL_KIND, to: s.notify_email, name: "Founders Doc", subject: line.replace(/^\S+\s/, ""), html: `<p style="font-family:Arial,sans-serif;font-size:14px;">${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p><p style="font-family:Arial,sans-serif;font-size:14px;"><a href="https://foundersdoc.com/admin/booking">Open FD Booking</a></p>`, text: line, link: "https://foundersdoc.com/admin/booking" }).catch(() => false);
}

/* ── reading ─────────────────────────────────────────────────────────── */

export async function bookableTypes(store = needStore()): Promise<BookingType[]> {
  return (await store.types()).filter((t) => t.active);
}
async function typeBySlug(store: BookingStore, slug: string): Promise<BookingType> {
  const t = (await store.types()).find((x) => x.slug === slug && x.active);
  if (!t) throw new BookingError("This call cannot be booked.", 404);
  return t;
}
async function typeOf(store: BookingStore, b: Booking): Promise<BookingType> {
  const t = (await store.types()).find((x) => x.id === b.type_id);
  if (!t) throw new BookingError("This booking's call no longer exists.", 404);
  return t;
}

/** every busy time from both our bookings and the host's Outlook */
async function busyBetween(store: BookingStore, from: number, to: number, except?: string) {
  const [ours, outlook] = await Promise.all([store.busy(from, to, except), outlookBusy(store, from, to)]);
  return [...ours, ...outlook];
}

export async function freeTimes(slug: string, from: string, days: number, store = needStore(), except?: string): Promise<{ type: BookingType; days: Day[] }> {
  const t = await typeBySlug(store, slug);
  const s = await store.settings();
  const n = Math.min(Math.max(days, 1), 42);
  const start = Date.parse(`${from}T00:00:00+08:00`);
  const busy = await busyBetween(store, start - 86_400_000, start + (n + 1) * 86_400_000, except);
  return { type: t, days: freeDays(s, t, busy, Date.now(), from, n) };
}

/* ── booking ─────────────────────────────────────────────────────────── */

export async function book(body: Record<string, unknown>, origin: string): Promise<{ pay?: string; done?: string }> {
  const store = needStore();
  const d = cleanDetails(body);
  if (typeof d === "string") throw new BookingError(d);
  const t = await typeBySlug(store, String(body.type ?? ""));
  const startIso = String(body.start ?? "");
  const s = await store.settings();
  const at = Date.parse(startIso);
  const busy = Number.isFinite(at) ? await busyBetween(store, at - 86_400_000, at + 86_400_000) : [];
  if (!isFree(s, t, busy, Date.now(), startIso)) throw new BookingError("Sorry, that time has just been taken. Please choose another.", 409);

  const paying = t.price_cents > 0 && s.pay_first;
  const stripeOn = isStripeConfigured();
  if (paying && !stripeOn && !isPreview()) throw new BookingError("Paying online is not switched on yet. Please book through the contact page.", 503);

  const holding = paying && stripeOn;
  const id = await store.hold({ type: t, start: at, ...d, status: holding ? "held" : "confirmed", holdUntil: holding ? Date.now() + HOLD_MINUTES * 60_000 : null });
  if (!id) throw new BookingError("Sorry, that time has just been taken. Please choose another.", 409);
  const b = (await store.get(id))!;

  if (!holding) {
    /* free calls, "pay later" calls, and the local preview (no Stripe there: marked as paid so the emails read as they will) */
    if (paying) await store.update(id, { paid_at: new Date().toISOString() });
    await afterConfirm(store, (await store.get(id))!, t, origin);
    return { done: `${origin}/book/done?t=${encodeURIComponent(manageToken(id))}` };
  }

  const token = manageToken(id);
  try {
    const session = await stripe().checkout.sessions.create({
      mode: "payment",
      customer_email: d.email,
      line_items: [{ quantity: 1, price_data: { currency: t.currency, unit_amount: t.price_cents, product_data: { name: `Founders Doc: ${t.name}`, description: when(b.start_at, b.end_at) } } }],
      metadata: { product: "fd_booking", booking_id: id },
      payment_intent_data: { metadata: { product: "fd_booking", booking_id: id }, description: `Founders Doc: ${t.name}` },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${origin}/book/done?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/api/booking/release?t=${encodeURIComponent(token)}`,
    });
    await store.update(id, { stripe_session: session.id });
    if (!session.url) throw new Error("Stripe gave no page to pay on.");
    return { pay: session.url };
  } catch (e) {
    await store.update(id, { status: "expired" });
    console.error("[booking] checkout failed:", e);
    throw new BookingError("The payment page could not be opened. Please try again in a moment.", 502);
  }
}

/** they left Stripe's page without paying: free the time straight away */
export async function release(token: string): Promise<string | null> {
  const store = needStore();
  const id = readToken(token);
  const b = id ? await store.get(id) : null;
  if (!b) return null;
  if (b.status === "held") {
    await store.update(b.id, { status: "expired" });
    if (b.stripe_session && isStripeConfigured()) await stripe().checkout.sessions.expire(b.stripe_session).catch(() => null);
  }
  return (await typeOf(store, b).catch(() => null))?.slug ?? null;
}

/** a Stripe page was paid: confirm the booking (the webhook and the return page both call this; it is safe twice) */
export async function confirmSession(sessionId: string, origin: string): Promise<Booking | null> {
  const store = needStore();
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId) || !isStripeConfigured()) return null;
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.metadata?.product !== "fd_booking" || session.payment_status !== "paid") return null;
  const b = await store.get(session.metadata.booking_id ?? "");
  if (!b || b.stripe_session !== session.id) return null;
  if (b.status === "confirmed") return b;
  if (b.status !== "held" && b.status !== "expired") return b;
  const t = await typeOf(store, b);
  /* paid after the hold ran out and someone else took the time: keep it, and tell the team to sort it out */
  const clash = b.status === "expired" && (await store.busy(Date.parse(b.start_at), Date.parse(b.busy_until), b.id)).length > 0;
  await store.update(b.id, { status: "confirmed", hold_until: null, paid_at: new Date().toISOString(), amount_cents: session.amount_total ?? b.amount_cents });
  const now = (await store.get(b.id))!;
  if (clash) await tellTeam(store, `⚠ Paid after the hold ran out, and the time was taken meanwhile: please move one of the calls. ${teamLine("booked", now, t)}`);
  await afterConfirm(store, now, t, origin);
  return now;
}

async function afterConfirm(store: BookingStore, b: Booking, t: BookingType, origin: string) {
  const s = await store.settings();
  const l = links(b, origin);
  if (s.ms_account) {
    const ev = await outlookAdd(store, b, t, s.video === "teams", l.manage);
    if (ev) {
      await store.update(b.id, { ms_event_id: ev.id, join_url: ev.joinUrl });
      b = { ...b, ms_event_id: ev.id, join_url: ev.joinUrl };
    }
  }
  await mail(b.email, b.name, bookedEmail(b, t, s, l), l.manage);
  await tellTeam(store, teamLine("booked", b, t));
}

/* ── the booker's own page: move or cancel ───────────────────────────── */

export type Manage = { booking: Booking; type: BookingType; canChange: boolean; deadline: string; join: string | null };

export async function manage(token: string): Promise<Manage | null> {
  const store = needStore();
  const id = readToken(token);
  const b = id ? await store.get(id) : null;
  if (!b || (b.status !== "confirmed" && b.status !== "cancelled")) return null;
  const s = await store.settings();
  const t = await typeOf(store, b);
  return {
    booking: b,
    type: t,
    canChange: b.status === "confirmed" && canChange(b.start_at, Date.now(), s.days_off),
    deadline: new Date(changeDeadline(b.start_at, s.days_off)).toISOString(),
    join: b.join_url || (s.video === "link" ? s.video_link : null),
  };
}

export async function reschedule(token: string, startIso: string, origin: string): Promise<Booking> {
  const store = needStore();
  const m = await manage(token);
  if (!m || m.booking.status !== "confirmed") throw new BookingError("This booking cannot be changed.", 404);
  if (!m.canChange) throw new BookingError("It is less than 1 Business Day before the call, so it can no longer be moved here. Please reply to your confirmation email.", 409);
  const s = await store.settings();
  const at = Date.parse(startIso);
  const busy = Number.isFinite(at) ? await busyBetween(store, at - 86_400_000, at + 86_400_000, m.booking.id) : [];
  if (m.booking.ms_event_id) {
    /* the call's own event in Outlook is not a clash with itself */
    const own = { start: Date.parse(m.booking.start_at), end: Date.parse(m.booking.end_at) };
    for (let i = busy.length - 1; i >= 0; i--) if (busy[i].start === own.start && busy[i].end === own.end) busy.splice(i, 1);
  }
  if (!isFree(s, m.type, busy, Date.now(), startIso)) throw new BookingError("Sorry, that time is not free. Please choose another.", 409);
  if (!(await store.move(m.booking, m.type, at))) throw new BookingError("Sorry, that time has just been taken. Please choose another.", 409);
  const b = (await store.get(m.booking.id))!;
  await outlookMove(store, b);
  const l = links(b, origin);
  await mail(b.email, b.name, movedEmail(b, m.type, s, l), l.manage);
  await tellTeam(store, teamLine("moved", b, m.type));
  return b;
}

export async function cancel(token: string, origin: string): Promise<Booking> {
  const store = needStore();
  const m = await manage(token);
  if (!m || m.booking.status !== "confirmed") throw new BookingError("This booking cannot be changed.", 404);
  if (!m.canChange) throw new BookingError("It is less than 1 Business Day before the call, so it can no longer be cancelled here and is non-refundable. Please reply to your confirmation email.", 409);
  return cancelBooking(store, m.booking, m.type, "client", origin);
}

async function cancelBooking(store: BookingStore, b: Booking, t: BookingType, by: "client" | "team", origin: string): Promise<Booking> {
  await store.update(b.id, { status: "cancelled", cancelled_at: new Date().toISOString(), cancelled_by: by });
  const now = (await store.get(b.id))!;
  await outlookCancel(store, now, by === "client" ? "Cancelled by the guest." : "Cancelled by Founders Doc.");
  await mail(now.email, now.name, cancelledEmail(now, t, links(now, origin), by), `${origin}/book`);
  await tellTeam(store, teamLine("cancelled", now, t));
  return now;
}

export async function ics(token: string, origin: string): Promise<{ name: string; body: string } | null> {
  const m = await manage(token);
  if (!m) return null;
  return { name: `founders-doc-${sgDate(Date.parse(m.booking.start_at))}.ics`, body: bookingIcs(m.booking, m.type, m.join, links(m.booking, origin).manage, new Date().toISOString()) };
}

/* ── the team ────────────────────────────────────────────────────────── */

export async function adminCancel(id: string, origin: string): Promise<Booking> {
  const store = needStore();
  const b = await store.get(id);
  if (!b || b.status !== "confirmed") throw new BookingError("Only a confirmed booking can be cancelled.", 404);
  return cancelBooking(store, b, await typeOf(store, b), "team", origin);
}

/** pays back what was paid, on Stripe; only ever pressed by an admin */
export async function adminRefund(id: string): Promise<Booking> {
  const store = needStore();
  const b = await store.get(id);
  if (!b || !b.paid_at || b.refunded_at) throw new BookingError("There is no payment to refund on this booking.", 400);
  if (b.stripe_session && isStripeConfigured()) {
    const session = await stripe().checkout.sessions.retrieve(b.stripe_session);
    const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (!pi) throw new BookingError("Stripe has no payment for this booking.", 409);
    await stripe().refunds.create({ payment_intent: pi, reason: "requested_by_customer", metadata: { product: "fd_booking", booking_id: b.id } });
  } else if (!isPreview()) throw new BookingError("This booking was not paid on Stripe: refund it where it was paid.", 409);
  await store.update(b.id, { refunded_at: new Date().toISOString() });
  return (await store.get(b.id))!;
}

/** once an hour: free the times nobody paid for, and send the reminders that are due */
export async function hourly(origin: string, now = Date.now()): Promise<{ expired: number; reminded: number }> {
  const store = needStore();
  const s = await store.settings();
  const list = await store.list(now - 86_400_000);
  let expired = 0;
  let reminded = 0;
  for (const b of list) {
    if (b.status === "held" && b.hold_until && Date.parse(b.hold_until) < now) {
      await store.update(b.id, { status: "expired" });
      expired++;
      continue;
    }
    if (b.status !== "confirmed") continue;
    const due = dueReminder(b.start_at, b.created_at, now, s.reminder_hours, b.reminded ?? []);
    if (!due) continue;
    if (due.send) {
      const t = await typeOf(store, b).catch(() => null);
      if (!t) continue;
      const l = links(b, origin);
      if (await mail(b.email, b.name, reminderEmail(b, t, s, l, due.send), l.manage)) reminded++;
    }
    await store.update(b.id, { reminded: [...(b.reminded ?? []), ...due.mark] });
  }
  return { expired, reminded };
}

export const todaySg = () => sgDate(Date.now());
export const nextDays = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
