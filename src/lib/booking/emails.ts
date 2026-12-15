import { cosecFrame, cosecSection } from "@/lib/cosec/access-email";
import { type Booking, type BookingType, money, when } from "./core";

/**
 * FD Booking's emails (0393), in the house style of our client emails (logo, dark band, cards, sign-off). The
 * booker gets: booked, a reminder before the call, moved, cancelled. The team gets one line per new booking.
 * Pure, so they can be previewed and tested on their own. No email ever carries a card number or a payment link.
 */

const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type Links = { manage: string; ics: string; site: string };
export type Mail = { subject: string; html: string; text: string };

/** a button that reads as one in every mail app (see the access email, 0389) */
function button(text: string, href: string, dark = false) {
  const fill = dark ? "#161616" : "#f2c14e";
  const edge = dark ? "#000000" : "#c99a2c";
  const ink = dark ? "#ffffff" : "#161616";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${fill}" style="background-color:${fill};border:1px solid ${edge};border-bottom:3px solid ${edge};border-radius:10px;padding:12px 26px 11px 26px;">
<a href="${esc(href)}" style="display:inline-block;font-family:${FONT};font-size:15px;line-height:22px;font-weight:bold;color:${ink};text-decoration:none;white-space:nowrap;">${esc(text)} &rarr;</a></td></tr></table>`;
}
const para = (html: string, top = 28) => `<tr><td class="px" style="padding:${top}px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">${html}</td></tr>`;
const buttons = (a: string, b?: string) =>
  `<tr><td class="px" style="padding:22px 32px 0 32px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td>${a}</td>${b ? `<td width="10" style="width:10px;">&nbsp;</td><td>${b}</td>` : ""}</tr></table></td></tr>`;

function callRows(b: Booking, t: BookingType, settings: { video: string; video_link: string | null }) {
  const join = b.join_url || (settings.video === "link" ? settings.video_link : null);
  const rows: Array<[string, string]> = [
    ["Call", esc(t.name)],
    ["When", esc(when(b.start_at, b.end_at))],
    ["Where", join ? `<a href="${esc(join)}" style="color:#161616;">Join the video call</a>` : "We will send you the video call link before the call."],
  ];
  if (b.paid_at && b.amount_cents) rows.push(["Paid", esc(money(b.amount_cents, b.currency))]);
  if (b.company) rows.push(["Company", esc(b.company)]);
  return rows;
}
const BEFORE = "Please send the documents and the specific queries at least 12 hours in advance, by replying to this email.";
const CHANGE =
  "If you wish to reschedule the call, please let us know at least 1 Business Day in advance, failing which the booking will be cancelled and is non-refundable. You can move or cancel the call yourself with the button below.";
const plainRows = (rows: Array<[string, string]>) => rows.map(([k, v]) => `${k}: ${v.replace(/<[^>]+>/g, "")}`);
const SIGN = ["", "Should you have any questions, please reply to this email.", "", "Kind regards,", "Founders Doc"];

export function bookedEmail(b: Booking, t: BookingType, s: { video: string; video_link: string | null }, l: Links): Mail {
  const subject = `Booked: ${t.name}, ${when(b.start_at, b.end_at).replace(/ \(Singapore.*$/, "")}`;
  const rows = callRows(b, t, s);
  const body =
    para(`<p style="margin:0 0 14px 0;color:#161616;">Dear ${esc(b.name)},</p><p style="margin:0;">Thank you for booking a call with Founders Doc. Your call is confirmed.</p>`) +
    cosecSection("Your call", rows, { raw: true }) +
    buttons(button("Add to calendar", l.ics), button("Move or cancel", l.manage, true)) +
    cosecSection("Before the call", [["Documents and queries", BEFORE], ["Rescheduling", CHANGE]]);
  const html = cosecFrame({ title: subject, preheader: `Your ${t.name} is confirmed: ${when(b.start_at, b.end_at)}.`, eyebrow: "FD Consult", hero: "Your call is booked", sub: when(b.start_at, b.end_at), body });
  const text = [`Dear ${b.name},`, "", "Thank you for booking a call with Founders Doc. Your call is confirmed.", "", ...plainRows(rows), "", `Add to calendar: ${l.ics}`, `Move or cancel: ${l.manage}`, "", BEFORE, "", CHANGE, ...SIGN].join("\n");
  return { subject, html, text };
}

export function reminderEmail(b: Booking, t: BookingType, s: { video: string; video_link: string | null }, l: Links, hours: number): Mail {
  const soon = hours <= 1 ? "in 1 hour" : hours < 24 ? `in ${hours} hours` : hours === 24 ? "tomorrow" : `in ${Math.round(hours / 24)} days`;
  const subject = `Reminder: your ${t.name} is ${soon}`;
  const rows = callRows(b, t, s);
  const join = b.join_url || (s.video === "link" ? s.video_link : null);
  const body =
    para(`<p style="margin:0 0 14px 0;color:#161616;">Dear ${esc(b.name)},</p><p style="margin:0;">A reminder that your call with Founders Doc is ${esc(soon)}.</p>`) +
    cosecSection("Your call", rows, { raw: true }) +
    buttons(join ? button("Join the video call", join) : button("Add to calendar", l.ics), button("Move or cancel", l.manage, true));
  const html = cosecFrame({ title: subject, preheader: `${t.name}: ${when(b.start_at, b.end_at)}.`, eyebrow: "FD Consult", hero: `Your call is ${soon}`, sub: when(b.start_at, b.end_at), body });
  const text = [`Dear ${b.name},`, "", `A reminder that your call with Founders Doc is ${soon}.`, "", ...plainRows(rows), "", `Move or cancel: ${l.manage}`, ...SIGN].join("\n");
  return { subject, html, text };
}

export function movedEmail(b: Booking, t: BookingType, s: { video: string; video_link: string | null }, l: Links): Mail {
  const subject = `Moved: ${t.name}, ${when(b.start_at, b.end_at).replace(/ \(Singapore.*$/, "")}`;
  const rows = callRows(b, t, s);
  const was = b.moved_from ? `<p style="margin:10px 0 0 0;">It was ${esc(when(b.moved_from, new Date(Date.parse(b.moved_from) + t.minutes * 60_000).toISOString()))}.</p>` : "";
  const body =
    para(`<p style="margin:0 0 14px 0;color:#161616;">Dear ${esc(b.name)},</p><p style="margin:0;">Your call has been moved to the new time below.</p>${was}`) +
    cosecSection("Your call", rows, { raw: true }) +
    buttons(button("Add to calendar", l.ics), button("Move or cancel", l.manage, true));
  const html = cosecFrame({ title: subject, preheader: `New time: ${when(b.start_at, b.end_at)}.`, eyebrow: "FD Consult", hero: "Your call has been moved", sub: when(b.start_at, b.end_at), body });
  const text = [`Dear ${b.name},`, "", "Your call has been moved to the new time below.", "", ...plainRows(rows), "", `Add to calendar: ${l.ics}`, `Move or cancel: ${l.manage}`, ...SIGN].join("\n");
  return { subject, html, text };
}

export function cancelledEmail(b: Booking, t: BookingType, l: Links, by: "client" | "team"): Mail {
  const subject = `Cancelled: ${t.name}, ${when(b.start_at, b.end_at).replace(/ \(Singapore.*$/, "")}`;
  const paid = Boolean(b.paid_at && b.amount_cents);
  const lines = [
    by === "client" ? "Your call has been cancelled, as you asked." : "We have had to cancel your call. We are sorry for the inconvenience.",
    ...(paid ? [`We will refund your payment of ${money(b.amount_cents, b.currency)} to the card you used.`] : []),
    "You are welcome to book another time whenever it suits you.",
  ];
  const body =
    para(`<p style="margin:0 0 14px 0;color:#161616;">Dear ${esc(b.name)},</p>${lines.map((x) => `<p style="margin:0 0 10px 0;">${esc(x)}</p>`).join("")}`) +
    cosecSection("The cancelled call", [["Call", t.name], ["When", when(b.start_at, b.end_at)]]) +
    buttons(button("Book another time", `${l.site}/book`));
  const html = cosecFrame({ title: subject, preheader: lines[0], eyebrow: "FD Consult", hero: "Your call is cancelled", sub: when(b.start_at, b.end_at), body });
  const text = [`Dear ${b.name},`, "", ...lines, "", `Call: ${t.name}`, `When: ${when(b.start_at, b.end_at)}`, "", `Book another time: ${l.site}/book`, ...SIGN].join("\n");
  return { subject, html, text };
}

/** One line for the team (Slack and the notice email): never the booker's queries, which stay in the admin page. */
export function teamLine(kind: "booked" | "moved" | "cancelled" | "late", b: Booking, t: BookingType): string {
  const head = { booked: "📅 New booking", moved: "🔁 Booking moved", cancelled: "✖ Booking cancelled", late: "⚠ Cancelled too late (non-refundable)" }[kind];
  const paid = b.paid_at && b.amount_cents ? ` · paid ${money(b.amount_cents, b.currency)}` : "";
  const refund = kind === "cancelled" && b.paid_at && b.amount_cents && !b.refunded_at ? " · refund due" : "";
  return `${head}: ${t.name} · ${when(b.start_at, b.end_at)} · ${b.name}${b.company ? ` (${b.company})` : ""}${paid}${refund}`;
}
