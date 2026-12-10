import Link from "next/link";
import type { Glance as Figures } from "@/lib/cosec/portfolio";
import Icon from "./Icon";
import { money } from "./format";

/**
 * Three small charts on the team's list (0372): open filings by the month
 * they fall due, open requests by step, and this year's invoices.
 *
 * Drawn with plain boxes, no chart library. Blue is "with Founders Doc" and
 * gold is "waiting on the client", as everywhere else on the dashboard (the
 * pair was checked for colour-blind separation in both themes). Every column
 * and bar says its figures on hover or focus; the lists behind them are one
 * click away, so nothing is shown by colour alone.
 */

const COL_H = 112;

export default function Glance({ g }: { g: Figures }) {
  const slots = [...(g.late.fd + g.late.client ? [{ key: "late", label: "Late", year: "", fd: g.late.fd, client: g.late.client, late: true }] : []), ...g.months.map((m) => ({ ...m, late: false }))];
  const max = Math.max(1, ...slots.map((s) => s.fd + s.client));
  const open = slots.reduce((n, s) => n + s.fd + s.client, 0);
  const stepMax = Math.max(1, ...g.steps.map((s) => s.n));
  const requests = g.steps.reduce((n, s) => n + s.n, 0);
  const inv = g.invoices;
  const invTotal = inv.paidYear + inv.due + inv.overdue;
  const pct = (n: number) => (invTotal ? (n / invTotal) * 100 : 0);
  const px = (n: number) => Math.max(n ? 6 : 0, Math.round((n / max) * COL_H));

  return (
    <section className="cs-glance" aria-label="At a glance">
      <figure className="cs-box cs-chart wide">
        <figcaption>
          <span>
            <b>Open filings by month due</b>
            <small>
              {open} in the next 12 months{g.late.fd + g.late.client ? `, ${g.late.fd + g.late.client} already late` : ""}
            </small>
          </span>
          <span className="cs-legend">
            <i className="fd" /> With FD
            <i className="client" /> Waiting on client
          </span>
        </figcaption>
        <ol className="cs-cols">
          {slots.map((s) => {
            const total = s.fd + s.client;
            return (
              <li key={s.key} tabIndex={total ? 0 : undefined} className={s.late ? "late" : undefined}>
                <span className="stack" style={{ height: COL_H }}>
                  {total > 0 && <span className="n">{total}</span>}
                  {s.client > 0 && <span className="seg client" style={{ height: px(s.client) }} />}
                  {s.fd > 0 && <span className="seg fd" style={{ height: px(s.fd) }} />}
                </span>
                <span className="x">
                  {s.label}
                  <small>{s.label === "Jan" || s.key === slots.find((k) => !k.late)?.key ? s.year : " "}</small>
                </span>
                {total > 0 && (
                  <span className="cs-tip" role="tooltip">
                    <b>{s.late ? "Already late" : `${s.label} ${s.year}`}</b>
                    {total} filing{total === 1 ? "" : "s"}
                    <span>
                      <i className="fd" /> With FD: {s.fd}
                    </span>
                    <span>
                      <i className="client" /> Waiting on client: {s.client}
                    </span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <Link className="cs-more" href="/cosec/upcoming">
          See the list <Icon name="arrow" size={14} />
        </Link>
      </figure>

      <figure className="cs-box cs-chart">
        <figcaption>
          <span>
            <b>Open requests by step</b>
            <small>
              {requests} open{g.quietRequests ? ` · ${g.quietRequests} with no update for over a week` : ""}
            </small>
          </span>
        </figcaption>
        <ul className="cs-hbars">
          {g.steps.map((s) => (
            <li key={s.label} title={`${s.label}: ${s.n}`}>
              <span className="l">{s.label}</span>
              <span className="track">
                <span className="bar" style={{ width: `${(s.n / stepMax) * 100}%` }} />
              </span>
              <span className="v">{s.n}</span>
            </li>
          ))}
        </ul>
      </figure>

      <figure className="cs-box cs-chart">
        <figcaption>
          <span>
            <b>Invoices in {inv.year}</b>
            <small>{money(inv.due + inv.overdue)} outstanding</small>
          </span>
        </figcaption>
        <div className="cs-split" role="img" aria-label={`Paid ${money(inv.paidYear)}, due ${money(inv.due)}, overdue ${money(inv.overdue)}`}>
          {inv.paidYear > 0 && <span className="paid" style={{ width: `${pct(inv.paidYear)}%` }} />}
          {inv.due > 0 && <span className="due" style={{ width: `${pct(inv.due)}%` }} />}
          {inv.overdue > 0 && <span className="over" style={{ width: `${pct(inv.overdue)}%` }} />}
          {!invTotal && <span className="none" style={{ width: "100%" }} />}
        </div>
        <ul className="cs-keys">
          <li>
            <i className="paid" />
            <Icon name="check" size={13} /> Paid this year <b>{money(inv.paidYear)}</b>
          </li>
          <li>
            <i className="due" />
            <Icon name="clock" size={13} /> Not yet due <b>{money(inv.due)}</b>
          </li>
          <li>
            <i className="over" />
            <Icon name="alert" size={13} /> Overdue <b>{money(inv.overdue)}</b>
          </li>
        </ul>
      </figure>
    </section>
  );
}
