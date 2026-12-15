import { test } from "node:test";
import assert from "node:assert/strict";
import { type Booking, type BookingType, DEFAULT_SETTINGS, canChange, changeDeadline, cleanDetails, dueReminder, freeDays, isFree, money, parseHours, sgDate, sgInstant, sgTime, when } from "./core";
import { bookingIcs } from "./ics";
import { bookedEmail, cancelledEmail, reminderEmail, teamLine } from "./emails";

/* FD Booking (0393): the rules, with Singapore times written out so each case can be read on its own. */

const T: BookingType = { id: "t1", slug: "consult-30", name: "30 min consult", grp: "consult", minutes: 30, price_cents: 30000, currency: "usd", queries: 3, review: "Standard", guidance: "Basic", ideal: "quick clarifications", notice_hours: 24, buffer_minutes: 15, active: true, sort: 10 };
const S = { ...DEFAULT_SETTINGS };
const at = (date: string, hm: string) => sgInstant(date, hm);
const times = (date: string, now: number, busy: Array<{ start: number; end: number }> = [], t = T, s = S) => freeDays(s, t, busy, now, date, 1)[0].slots.map((x) => sgTime(Date.parse(x.start)));

test("Singapore time is UTC+8 all year", () => {
  assert.equal(new Date(at("2026-12-15", "09:00")).toISOString(), "2026-12-15T01:00:00.000Z");
  assert.equal(sgDate(Date.parse("2026-12-15T17:30:00Z")), "2026-12-16");
  assert.equal(sgTime(Date.parse("2026-12-15T01:30:00Z")), "09:30");
});

test("free times: open hours, every 30 minutes, the call ends inside the hours", () => {
  const now = at("2026-12-10", "09:00");
  const t = times("2026-12-15", now); // a Tuesday
  assert.equal(t[0], "09:00");
  assert.equal(t.at(-1), "17:30");
  assert.equal(t.length, 18);
  assert.deepEqual(times("2026-12-19", now), [], "Saturday is closed");
  assert.deepEqual(times("2026-12-15", now, [], T, { ...S, days_off: ["2026-12-15"] }), [], "a day off is closed");
});

test("free times: at least the call's notice from now, and within the days ahead", () => {
  const now = at("2026-12-14", "10:00"); // Monday 10am
  assert.equal(times("2026-12-15", now)[0], "10:00", "24 hours' notice: Tuesday from 10am");
  const urgent = { ...T, notice_hours: 2 };
  assert.equal(times("2026-12-14", now, [], urgent)[0], "12:00", "urgent: 2 hours' notice");
  assert.deepEqual(times("2027-01-20", now), [], "more than 30 days ahead");
  assert.deepEqual(times("2026-12-13", now), [], "a past date");
});

test("free times: clear of other bookings and the gap after them, and of Outlook", () => {
  const now = at("2026-12-10", "09:00");
  /* another call 10:00-10:30, kept busy until 10:45 */
  const busy = [{ start: at("2026-12-15", "10:00"), end: at("2026-12-15", "10:45") }];
  const t = times("2026-12-15", now, busy);
  assert.ok(!t.includes("09:30"), "09:30 + 30 min + 15 min gap runs into 10:00");
  assert.ok(t.includes("09:00"));
  assert.ok(!t.includes("10:00") && !t.includes("10:30"));
  assert.ok(t.includes("11:00"));
  assert.equal(isFree(S, T, busy, now, new Date(at("2026-12-15", "11:00")).toISOString()), true);
  assert.equal(isFree(S, T, busy, now, new Date(at("2026-12-15", "10:30")).toISOString()), false);
  assert.equal(isFree(S, T, busy, now, new Date(at("2026-12-15", "11:10")).toISOString()), false, "not on the 30-minute grid");
  assert.equal(isFree(S, T, busy, now, "not a date"), false);
});

test("move or cancel: until the same time on the Business Day before", () => {
  const mon = new Date(at("2026-12-21", "10:00")).toISOString();
  assert.equal(new Date(changeDeadline(mon, [])).toISOString(), new Date(at("2026-12-18", "10:00")).toISOString(), "Monday's call: the Friday before");
  const wed = new Date(at("2026-12-16", "15:00")).toISOString();
  assert.equal(canChange(wed, at("2026-12-15", "14:59"), []), true);
  assert.equal(canChange(wed, at("2026-12-15", "15:00"), []), false);
  assert.equal(new Date(changeDeadline(wed, ["2026-12-15"])).toISOString(), new Date(at("2026-12-14", "15:00")).toISOString(), "a day off is not a Business Day");
});

test("reminders: the nearest one due, once, and not right after booking", () => {
  const start = new Date(at("2026-12-16", "10:00")).toISOString();
  const made = new Date(at("2026-12-01", "10:00")).toISOString();
  assert.equal(dueReminder(start, made, at("2026-12-15", "09:00"), [24, 1], []), null, "25 hours before: nothing yet");
  assert.deepEqual(dueReminder(start, made, at("2026-12-15", "10:00"), [24, 1], []), { send: 24, mark: [24] });
  assert.equal(dueReminder(start, made, at("2026-12-15", "12:00"), [24, 1], [24]), null, "sent already");
  assert.deepEqual(dueReminder(start, made, at("2026-12-16", "09:10"), [24, 1], [24]), { send: 1, mark: [1] });
  assert.deepEqual(dueReminder(start, made, at("2026-12-16", "09:30"), [24, 1], []), { send: 1, mark: [1, 24] }, "a late run sends only the nearest");
  const late = new Date(at("2026-12-16", "06:00")).toISOString();
  assert.deepEqual(dueReminder(start, late, at("2026-12-16", "07:00"), [24, 1], []), { send: 0, mark: [24] }, "booked 4 hours before: no 24-hour reminder");
  assert.equal(dueReminder(start, made, at("2026-12-16", "10:00"), [24, 1], []), null, "the call has started");
});

test("money, details and hours", () => {
  assert.equal(money(30000, "usd"), "US$300");
  assert.equal(money(49350, "usd"), "US$493.50");
  assert.equal(money(128000, "sgd"), "S$1,280");
  assert.equal(cleanDetails({ name: "", email: "a@b.co" }), "Please give your name.");
  assert.equal(cleanDetails({ name: "Ann", email: "nope" }), "Please give a valid email address.");
  assert.deepEqual(cleanDetails({ name: "  Ann  Lee ", email: "Ann@B.co", company: "", queries: "  Q1 " }), { name: "Ann Lee", email: "ann@b.co", company: "", queries: "Q1" });
  assert.deepEqual(parseHours({ "1": "9:00-12:00, 13:00-18:00", "6": "" }), { "1": [["09:00", "12:00"], ["13:00", "18:00"]] });
  assert.equal(typeof parseHours({ "2": "18:00-09:00" }), "string");
  assert.equal(typeof parseHours({ "2": "nine to five" }), "string");
});

const B: Booking = {
  id: "11111111-2222-4333-8444-555555555555",
  type_id: "t1",
  start_at: new Date(at("2026-12-16", "10:00")).toISOString(),
  end_at: new Date(at("2026-12-16", "10:30")).toISOString(),
  busy_until: new Date(at("2026-12-16", "10:45")).toISOString(),
  name: "Test Booker",
  email: "test.booker@example.com",
  company: "Acme (TEST)",
  queries: "Q1 <b>",
  status: "confirmed",
  hold_until: null,
  amount_cents: 30000,
  currency: "usd",
  stripe_session: null,
  paid_at: "2026-12-10T00:00:00Z",
  refunded_at: null,
  join_url: "https://teams.example/join?a=1&b=2",
  ms_event_id: null,
  reminded: [],
  cancelled_at: null,
  cancelled_by: null,
  moved_from: null,
  created_at: "2026-12-10T00:00:00Z",
};
const L = { manage: "https://foundersdoc.com/book/manage/tok", ics: "https://foundersdoc.com/api/booking/ics?t=tok", site: "https://foundersdoc.com" };

test("the calendar file", () => {
  const ics = bookingIcs(B, T, B.join_url, L.manage, "2026-12-10T00:00:00Z");
  assert.match(ics, /DTSTART:20261216T020000Z\r\n/);
  assert.match(ics, /DTEND:20261216T023000Z\r\n/);
  assert.match(ics, /UID:booking-11111111-2222-4333-8444-555555555555@foundersdoc\.com/);
  assert.ok(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75), "lines folded");
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
});

test("the emails", () => {
  assert.equal(when(B.start_at, B.end_at), "Wednesday 16 December 2026, 10am to 10:30am (Singapore time, GMT+8)");
  const m = bookedEmail(B, T, { video: "teams", video_link: null }, L);
  assert.equal(m.subject, "Booked: 30 min consult, Wednesday 16 December 2026, 10am to 10:30am");
  assert.ok(m.html.includes("https://teams.example/join?a=1&amp;b=2"), "the join link, escaped");
  assert.ok(m.html.includes(L.manage) && m.html.includes(L.ics));
  assert.ok(m.html.includes("US$300"));
  assert.ok(m.html.includes("at least 1 Business Day in advance"));
  assert.ok(!m.html.includes("Q1"), "the booker's queries are not repeated in emails");
  assert.ok(m.text.includes("Move or cancel: https://foundersdoc.com/book/manage/tok"));
  const r = reminderEmail({ ...B, join_url: null }, T, { video: "link", video_link: "https://zoom.example/j/1" }, L, 24);
  assert.equal(r.subject, "Reminder: your 30 min consult is tomorrow");
  assert.ok(r.html.includes("https://zoom.example/j/1"));
  const c = cancelledEmail(B, T, L, "client");
  assert.ok(c.text.includes("We will refund your payment of US$300"));
  assert.ok(!cancelledEmail({ ...B, paid_at: null }, T, L, "client").text.includes("refund"));
  assert.ok(teamLine("cancelled", B, T).endsWith("refund due"));
  assert.ok(!teamLine("booked", B, T).includes("Q1"), "queries never go to Slack");
});
