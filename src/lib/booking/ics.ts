import type { Booking, BookingType } from "./core";

/**
 * One booked call as a calendar file (.ics) for Outlook, Google Calendar or Apple Calendar (0393), with a reminder
 * an hour before. The UID is the booking's, so adding it again after a move updates the same event. Pure.
 */

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
const bytes = (s: string) => new TextEncoder().encode(s).length;
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (bytes(rest) > 75) {
    let n = 75;
    while (bytes(rest.slice(0, n)) > 75) n--;
    out.push(rest.slice(0, n));
    rest = ` ${rest.slice(n)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}

export function bookingIcs(b: Booking, t: BookingType, join: string | null, manage: string, stamp: string): string {
  const desc = [`${t.name} with Founders Doc.`, join ? `Join: ${join}` : "We will send you the video call link before the call.", `Move or cancel: ${manage}`].join("\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Founders Doc//FD Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:booking-${b.id}@foundersdoc.com`,
    `DTSTAMP:${utc(stamp)}`,
    `DTSTART:${utc(b.start_at)}`,
    `DTEND:${utc(b.end_at)}`,
    `SUMMARY:${esc(`Founders Doc: ${t.name}`)}`,
    `DESCRIPTION:${esc(desc)}`,
    ...(join ? [`LOCATION:${esc(join)}`, `URL:${esc(join)}`] : []),
    `STATUS:${b.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(`${t.name} in 1 hour`)}`,
    "TRIGGER:-PT1H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
