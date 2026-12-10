import type { Deadline } from "./deadlines";

/**
 * A client's open deadlines as a calendar file (.ics) for Outlook or Google
 * Calendar (0368): all-day events with a reminder 14 days before. The UID is
 * fixed per company, year and filing, so importing again updates the event
 * instead of adding a second one. Pure.
 */

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
const ymd = (iso: string) => iso.replace(/-/g, "");
const bytes = (s: string) => new TextEncoder().encode(s).length;
const nextDay = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Fold lines longer than 75 octets, as RFC 5545 asks. */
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

export type IcsItem = { company: { slug: string; name: string }; deadline: Deadline };

export function deadlinesIcs(calendarName: string, items: IcsItem[], stamp: string): string {
  const now = stamp.replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Founders Doc//Cosec dashboard//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(calendarName)}`];
  for (const { company, deadline: d } of items) {
    if (d.status === "done") continue;
    lines.push(
      "BEGIN:VEVENT",
      `UID:cosec-${company.slug}-${d.fye}-${d.kind}@foundersdoc.com`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${ymd(d.due)}`,
      `DTEND;VALUE=DATE:${ymd(nextDay(d.due))}`,
      `SUMMARY:${esc(`${company.name}: ${d.title}`)}`,
      `DESCRIPTION:${esc(`Due ${d.due}. ${d.rule}.${d.note ? ` ${d.note}` : ""}`)}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(`${d.title} due in 14 days`)}`,
      "TRIGGER:-P14D",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
