"use client";

import { useMemo, useState } from "react";
import { deadlineDates } from "@/lib/cosec/deadlines";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fmt = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const todayIso = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
};
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * 0421: "Try it": a year's filing deadlines from the financial year end, worked out exactly as the dashboard does
 * (lib/cosec/deadlines.ts deadlineDates). Nothing is sent or saved.
 */
export default function DeadlineTry() {
  const now = new Date();
  const [month, setMonth] = useState(12);
  const [year, setYear] = useState(now.getFullYear());
  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1, now.getFullYear() + 2];

  const rows = useMemo(() => {
    const fye = `${year}-${String(month).padStart(2, "0")}-${String(lastDay(year, month)).padStart(2, "0")}`;
    const today = todayIso();
    const withLeft = deadlineDates(fye).map((r) => ({ ...r, left: Math.round((Date.parse(r.due) - Date.parse(today)) / 86_400_000) }));
    const nextAt = withLeft.findIndex((r) => r.left >= 0);
    return { fye, list: withLeft.map((r, i) => ({ ...r, state: r.left < 0 ? "passed" : i === nextAt ? "next" : "later" })) };
  }, [month, year]);

  return (
    <div className="fe-try">
      <div className="fe-try-in">
        <label>
          Financial year ends in
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {FULL.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label>
          Of the year
          <div className="fe-seg fe-seg4" role="radiogroup" aria-label="Year">
            {years.map((y) => (
              <button key={y} type="button" role="radio" aria-checked={year === y} className={year === y ? "on" : ""} onClick={() => setYear(y)}>
                {y}
              </button>
            ))}
          </div>
        </label>
        <p className="fe-note">Year end: {fmt(rows.fye)}</p>
      </div>
      <div className="fe-try-out" aria-live="polite">
        <ol className="fe-try-list fe-dl">
          {rows.list.map((r) => (
            <li key={r.kind} className={r.state === "next" ? "next" : r.state === "passed" ? "vested" : ""}>
              <span className="dot" aria-hidden="true" />
              <span className="t">{r.title.replace(/ – .*/, "")}</span>
              <span className="d">{fmt(r.due)}</span>
              <span className="n">{r.rule}</span>
              <span className="s">{r.state === "passed" ? "Date passed" : r.left === 0 ? "Today" : `In ${r.left} days`}</span>
            </li>
          ))}
        </ol>
        <p className="fe-note">Some companies (for example dormant ones) may not need every filing; we confirm this with you. On the dashboard these dates are worked out for you every year, and you see whether each one is done.</p>
      </div>
    </div>
  );
}
