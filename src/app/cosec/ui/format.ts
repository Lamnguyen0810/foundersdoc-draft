import type { Deadline } from "@/lib/cosec/deadlines";

/** Dates, money and names as the cosec pages show them (0364, moved here in 0368). */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const day = (iso?: string) => {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  if (!m) return String(y);
  return d ? `${d} ${MONTHS[m - 1]} ${y}` : `${MONTHS[m - 1]} ${y}`;
};
export const fyeLabel = (mmdd: string) => {
  const [m, d] = mmdd.split("-").map(Number);
  return `${d} ${LONG[m - 1]}`;
};
export const money = (n: number, cur = "SGD") => `${cur === "SGD" ? "S$" : `${cur} `}${n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const initials = (name: string) =>
  name
    .replace(/\b(Pte|Ltd|Private|Limited)\.?/gi, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** "in 12 days", "today", "5 days late". */
export const relDays = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : n > 0 ? `in ${n} days` : n === -1 ? "1 day late" : `${-n} days late`);

export const STATUS: Record<Deadline["status"], { label: string; cls: string }> = {
  done: { label: "Done", cls: "ok" },
  check: { label: "To confirm", cls: "warn" },
  overdue: { label: "Overdue", cls: "bad" },
  soon: { label: "Due soon", cls: "warn" },
  later: { label: "Upcoming", cls: "mute" },
};
export const statusOf = (d: Deadline) => (d.notRequired ? { label: "Not required", cls: "mute" } : STATUS[d.status]);

export const MONTH_NAMES = LONG;
