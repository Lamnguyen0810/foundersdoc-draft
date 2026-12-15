"use client";

import { useEffect, useMemo, useState } from "react";
import type { Day } from "@/lib/booking/core";
import I from "./icons";

/**
 * Pick a day, then a time (0393). A week at a time; days with no free time are greyed out. Times are Singapore time;
 * when the visitor's own clock is different, their time is shown under each one too.
 */

const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const isoDay = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() || 7;

export default function SlotPicker({ slug, today, token, value, onPick }: { slug: string; today: string; token?: string; value: string | null; onPick: (start: string, label: string) => void }) {
  const [from, setFrom] = useState(today);
  const key = `${slug}|${from}|${token ?? ""}`;
  /* what the server answered, and for which week: while the week shown is not the one loaded, it is loading */
  const [got, setGot] = useState<{ key: string; days: Day[] | null; err: string }>({ key: "", days: null, err: "" });
  const [pickedDay, setDay] = useState<string | null>(null);
  const local = useMemo(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return new Date().getTimezoneOffset() !== -480 ? tz : null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let live = true;
    fetch(`/api/booking/slots?type=${encodeURIComponent(slug)}&from=${from}&days=7${token ? `&t=${encodeURIComponent(token)}` : ""}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { days?: Day[]; error?: string }) => live && setGot({ key, days: j.days ?? null, err: j.days ? "" : j.error || "The free times could not be loaded." }))
      .catch(() => live && setGot({ key, days: null, err: "The free times could not be loaded. Please check your connection." }));
    return () => {
      live = false;
    };
  }, [key, slug, from, token]);

  const days = got.key === key ? got.days : null;
  const err = got.key === key ? got.err : "";
  /* the day chosen, or else the first day with a free time */
  const day = days ? (pickedDay && days.some((x) => x.date === pickedDay && x.slots.length) ? pickedDay : (days.find((x) => x.slots.length)?.date ?? null)) : pickedDay;
  const chosen = days?.find((d) => d.date === day) ?? null;
  const month = `${MONTHS[Number((day ?? from).slice(5, 7)) - 1]} ${(day ?? from).slice(0, 4)}`;
  const theirs = (iso: string) => (local ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: local }).replace(" ", "").toLowerCase() : "");

  return (
    <div>
      <div className="bk-cal-h">
        <b>{month}</b>
        <div className="bk-arrows">
          <button type="button" className="bk-arrow" aria-label="Earlier week" disabled={from <= today} onClick={() => setFrom(addDays(from, -7) < today ? today : addDays(from, -7))}>
            <I n="left" />
          </button>
          <button type="button" className="bk-arrow" aria-label="Next week" onClick={() => setFrom(addDays(from, 7))}>
            <I n="right" />
          </button>
        </div>
      </div>
      {err && <p className="bk-err">{err}</p>}
      <div className="bk-days" role="listbox" aria-label="Day">
        {(days ?? Array.from({ length: 7 }, (_, i) => ({ date: addDays(from, i), slots: [] }))).map((d) => (
          <button
            key={d.date}
            type="button"
            role="option"
            aria-selected={d.date === day}
            className={`bk-day${d.date === day ? " on" : ""}`}
            disabled={!days || !d.slots.length}
            onClick={() => setDay(d.date)}
            title={d.slots.length ? `${d.slots.length} free times` : "No free time"}
          >
            <small>{WD[isoDay(d.date) - 1]}</small>
            <b>{Number(d.date.slice(8, 10))}</b>
            <i />
          </button>
        ))}
      </div>
      <p className="bk-tz">
        <span>
          Times in <b>Singapore time (GMT+8)</b>
        </span>
        {local && <span>Your time ({local.replace(/_/g, " ")}) shown under each</span>}
      </p>
      {!days ? (
        <div className="bk-times" aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => (
            <span className="bk-skel" key={i} />
          ))}
        </div>
      ) : !chosen ? (
        <p className="bk-empty">No free times this week. Try the next week.</p>
      ) : (
        <div className="bk-times" role="listbox" aria-label="Time">
          {chosen.slots.map((s) => (
            <button key={s.start} type="button" role="option" aria-selected={value === s.start} className={`bk-time${value === s.start ? " on" : ""}`} onClick={() => onPick(s.start, s.label)}>
              {s.label}
              {local && <small>{theirs(s.start)}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
