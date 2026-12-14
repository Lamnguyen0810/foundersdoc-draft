"use client";

import Link from "next/link";
import { billing, currentYear, filingProgress, ownership } from "@/lib/cosec/charts";
import { daysUntil, deadlinesFor } from "@/lib/cosec/deadlines";
import Icon from "./Icon";
import { useFile } from "./kit";
import { day, money, relDays } from "./format";

/**
 * Three charts on a client's Overview (0373): this year's filings as a ring,
 * who owns the company as a donut, and where the invoices stand. Each says
 * its figures in words beside it, so nothing is read from colour alone.
 */

const R = 46;
const C = 2 * Math.PI * R;

function Ring({ parts, children }: { parts: { len: number; cls: string }[]; children: React.ReactNode }) {
  const total = parts.reduce((n, p) => n + p.len, 0) || 1;
  const gap = parts.filter((p) => p.len > 0).length > 1 ? 3 : 0;
  /* Where each part starts along the ring: the lengths before it, added up. */
  const lens = parts.map((p) => (p.len / total) * C);
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((n, x) => n + x, 0));
  return (
    <div className="cs-ring">
      <svg viewBox="0 0 120 120" role="presentation" aria-hidden>
        <circle cx="60" cy="60" r={R} className="track" />
        {parts.map((p, i) => (lens[i] > 0 ? <circle key={i} cx="60" cy="60" r={R} className={p.cls} strokeDasharray={`${Math.max(0.01, lens[i] - gap)} ${C}`} strokeDashoffset={-starts[i]} transform="rotate(-90 60 60)" /> : null))}
      </svg>
      <div className="mid">{children}</div>
    </div>
  );
}

export default function ClientCharts() {
  const { company: c, today, self } = useFile();
  const base = `/cosec/${c.slug}`;
  /* 0375: a dashboard its owner keeps has no billing to chart until Founders Doc invoices them. */
  const noBilling = self && !(c.data.invoices ?? []).length;
  const years = filingProgress(deadlinesFor(c, today));
  const now = currentYear(years);
  const before = years.filter((y) => y.fye < (now?.fye ?? "")).slice(-2);
  const slices = ownership(c);
  const b = billing(c, today);
  const bTotal = b.paidYear + b.due + b.overdue;
  const pct = (n: number) => (bTotal ? (n / bTotal) * 100 : 0);

  return (
    <section className={`cs-viz${noBilling ? " two" : ""}`} aria-label="Charts">
      <figure className="cs-box cs-chart">
        <figcaption>
          <span>
            <b>{now ? `${now.label} filings` : "Filings"}</b>
            <small>{now?.next ? `Next: ${now.next.title.split(" – ")[0]}, ${now.next.status === "check" ? "to confirm" : relDays(daysUntil(now.next.due, today))}` : "Everything filed"}</small>
          </span>
          <Link className="cs-more" href={`${base}/deadlines`}>
            Open <Icon name="arrow" size={14} />
          </Link>
        </figcaption>
        <div className="cs-vizrow">
          <Ring parts={[{ len: now?.done ?? 0, cls: "good" }, { len: (now?.total ?? 1) - (now?.done ?? 0), cls: "none" }]}>
            <b>{now ? `${now.done}/${now.total}` : "—"}</b>
            <small>filed</small>
          </Ring>
          <ul className="cs-keys">
            {now && (
              <li>
                <i className={now.done === now.total ? "paid" : "due"} />
                {now.label} <b>{now.done} of {now.total}</b>
              </li>
            )}
            {before.reverse().map((y) => (
              <li key={y.fye}>
                <i className={y.done === y.total ? "paid" : "over"} />
                {y.label} <b>{y.done === y.total ? "All filed" : `${y.done} of ${y.total}`}</b>
              </li>
            ))}
            {now?.next && (
              <li className="cs-keynote">
                <Icon name="calendar" size={13} /> Due {day(now.next.due)}
              </li>
            )}
          </ul>
        </div>
      </figure>

      <figure className="cs-box cs-chart">
        <figcaption>
          <span>
            <b>Ownership</b>
            <small>{c.data.shares ? `${c.data.shares.issued.toLocaleString("en-SG")} shares issued` : "Share capital not recorded"}</small>
          </span>
          <Link className="cs-more" href={`${base}/people`}>
            Open <Icon name="arrow" size={14} />
          </Link>
        </figcaption>
        {slices.length ? (
          <div className="cs-vizrow">
            <Ring parts={slices.map((s, i) => ({ len: s.shares, cls: s.other ? "rest" : `s${i + 1}` }))}>
              <b>{slices.length === 1 ? "100%" : (c.data.shareholders ?? []).length}</b>
              <small>{slices.length === 1 ? "one holder" : "holders"}</small>
            </Ring>
            <ul className="cs-keys">
              {slices.map((s, i) => (
                <li key={s.name} title={`${s.name}: ${s.shares.toLocaleString("en-SG")} shares`}>
                  <i className={s.other ? "due" : `s${i + 1}`} />
                  <span className="nm">{s.name}</span> <b>{s.pct}%</b>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="cs-empty">No shareholders on the file yet.</p>
        )}
      </figure>

      {!noBilling && (
        <figure className="cs-box cs-chart">
          <figcaption>
            <span>
              <b>Billing in {b.year}</b>
              <small>{b.open ? `${money(b.due + b.overdue)} outstanding` : "Nothing outstanding"}</small>
            </span>
            <Link className="cs-more" href={`${base}/billing`}>
              Open <Icon name="arrow" size={14} />
            </Link>
          </figcaption>
          <div className="cs-split" role="img" aria-label={`Paid ${money(b.paidYear)}, not yet due ${money(b.due)}, overdue ${money(b.overdue)}`}>
            {b.paidYear > 0 && <span className="paid" style={{ width: `${pct(b.paidYear)}%` }} />}
            {b.due > 0 && <span className="due" style={{ width: `${pct(b.due)}%` }} />}
            {b.overdue > 0 && <span className="over" style={{ width: `${pct(b.overdue)}%` }} />}
            {!bTotal && <span className="none" style={{ width: "100%" }} />}
          </div>
          <ul className="cs-keys">
            <li>
              <i className="paid" />
              <Icon name="check" size={13} /> Paid this year <b>{money(b.paidYear)}</b>
            </li>
            <li>
              <i className="due" />
              <Icon name="clock" size={13} /> Not yet due <b>{money(b.due)}</b>
            </li>
            <li>
              <i className="over" />
              <Icon name="alert" size={13} /> Overdue <b>{money(b.overdue)}</b>
            </li>
            {c.data.retainer && (
              <li className="cs-keynote">
                <Icon name="receipt" size={13} /> Retainer {c.data.retainer.period}
                {c.data.retainer.renews ? `, renews ${day(c.data.retainer.renews)}` : ""}
              </li>
            )}
          </ul>
        </figure>
      )}
    </section>
  );
}
