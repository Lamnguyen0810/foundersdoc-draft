"use client";

import { useMemo, useState } from "react";
import { addYears, fmtDay, isoDay, parseDay } from "@/lib/esop/vesting";

/**
 * 0418: "Try it": one grant's vesting, worked out the way the dashboard does it (yearly tranches from the vesting
 * start, the options split evenly with any remainder in the last tranche). Nothing is sent or saved.
 */
export default function VestingTry() {
  const [options, setOptions] = useState("20000");
  const [start, setStart] = useState(() => {
    const t = new Date();
    return `${t.getFullYear() - 1}-${String(t.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [tranches, setTranches] = useState(4);

  const rows = useMemo(() => {
    const total = Math.max(0, Math.min(100_000_000, Math.floor(Number(options.replace(/[^\d]/g, "")) || 0)));
    if (!parseDay(start) || !total) return null;
    const each = Math.floor(total / tranches);
    const today = isoDay(new Date());
    let nextFound = false;
    return {
      total,
      list: Array.from({ length: tranches }, (_, k) => {
        const date = addYears(start, k + 1);
        const n = k === tranches - 1 ? total - each * (tranches - 1) : each;
        const vested = date <= today;
        const next = !vested && !nextFound;
        if (next) nextFound = true;
        return { k: k + 1, date, n, state: vested ? "vested" : next ? "next" : "later" };
      }),
    };
  }, [options, start, tranches]);

  const vested = rows ? rows.list.filter((r) => r.state === "vested").reduce((s, r) => s + r.n, 0) : 0;
  const pct = rows ? Math.round((vested / rows.total) * 100) : 0;
  const fmt = (n: number) => n.toLocaleString("en-SG");

  return (
    <div className="fe-try">
      <div className="fe-try-in">
        <label>
          Options granted
          <input inputMode="numeric" value={options} onChange={(e) => setOptions(e.target.value)} maxLength={12} />
        </label>
        <label>
          Vesting start
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          Yearly tranches
          <div className="fe-seg" role="radiogroup" aria-label="Yearly tranches">
            {[1, 2, 3, 4, 5].map((t) => (
              <button key={t} type="button" role="radio" aria-checked={tranches === t} className={tranches === t ? "on" : ""} onClick={() => setTranches(t)}>
                {t}
              </button>
            ))}
          </div>
        </label>
      </div>
      {rows ? (
        <div className="fe-try-out" aria-live="polite">
          <div className="fe-try-sum">
            <span>
              <b>{fmt(vested)}</b> of {fmt(rows.total)} options vested today
            </span>
            <span className="pct">{pct}%</span>
          </div>
          <div className="fe-try-bar" aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </div>
          <ol className="fe-try-list">
            {rows.list.map((r) => (
              <li key={r.k} className={r.state}>
                <span className="dot" aria-hidden="true" />
                <span className="t">Tranche {r.k}</span>
                <span className="d">{fmtDay(r.date)}</span>
                <span className="n">{fmt(r.n)} options</span>
                <span className="s">{r.state === "vested" ? "Vested" : r.state === "next" ? "Next" : "Upcoming"}</span>
              </li>
            ))}
          </ol>
          <p className="fe-note">On the dashboard this is worked out for every holder, with an alert and an approval before each vesting.</p>
        </div>
      ) : (
        <p className="fe-try-out fe-note">Add the number of options and a vesting start date.</p>
      )}
    </div>
  );
}
