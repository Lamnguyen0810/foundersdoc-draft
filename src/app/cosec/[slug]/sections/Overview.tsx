"use client";

import Link from "next/link";
import { daysUntil, deadlinesFor, forViewer, invoiceStatus, yearTimeline } from "@/lib/cosec/deadlines";
import { openRequests, requestAge } from "@/lib/cosec/requests";
import { officerChecks } from "@/lib/cosec/checks";
import { promosFor } from "@/lib/cosec/promo";
import Icon, { type IconName } from "../../ui/Icon";
import { useFile } from "../../ui/kit";
import { day, fyeLabel, money, relDays } from "../../ui/format";
import Who from "../../ui/Who";
import { billing, currentYear, filingProgress } from "@/lib/cosec/charts";

/**
 * The client's overview (0368). 0389 (Rachel: "too much information going on"; the ESOP dashboard's look): one
 * screen that answers three questions and sends you to the right page for the rest.
 *   1. Is everything in order?  The black band on top says so in a sentence, with the year's filings as a ring
 *      and the next deadline on a calendar leaf.
 *   2. What is the year's plan?  One line with a picture for every step and a "Today" mark.
 *   3. What needs me?           A short numbered list, shown only when there is something on it.
 * Under them, four shortcuts with one figure each. The question bar, the charts, the lists of requests and of
 * recent activity are not on this page any more: each has its own page in the menu. The company's details fold
 * away at the bottom.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/* the picture in each step of the year's line */
const STEP_ICON: Record<string, IconName> = { fye: "clock", eci: "coins", agm: "users", ar: "building", tax: "receipt", renewal: "calendar" };
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

/* "Needs attention" shows the first few; the rest are on their own pages */
const SHOWN = 4;
const R = 26;
const C = 2 * Math.PI * R;

type Attention = { tone: "bad" | "warn" | "info"; icon: IconName; text: string; sub?: string; href: string };

export default function Overview() {
  const { company: c, today, team, edit, self } = useFile();
  const base = `/cosec/${c.slug}`;
  /* 0394: the team's "to confirm" notes are not the client's to-dos, nor their next deadline */
  const deadlines = forViewer(deadlinesFor(c, today), team || self);
  const invoices = c.data.invoices ?? [];
  const open = invoices.filter((i) => invoiceStatus(i, today) !== "paid");
  const line = yearTimeline(deadlines, today);
  const requests = openRequests(c);
  const promos = promosFor(c);
  const year = currentYear(filingProgress(deadlines));
  const next = year?.next;
  const owed = billing(c, today);
  const currency = invoices[0]?.currency;
  const lateN = open.filter((i) => invoiceStatus(i, today) === "overdue").length;
  const holders = (c.data.shareholders ?? []).length;
  const docs = (c.data.documents ?? []).length;
  /* where "Today" sits on the year's line: between the two steps it falls between (not shown before the first or after the last) */
  const steps = line?.steps ?? [];
  const at = steps.findIndex((x, i) => x.date <= today && !!steps[i + 1] && today < steps[i + 1].date);
  const nowAt = at < 0 ? null : ((at + 0.5 + days(steps[at].date, today) / Math.max(1, days(steps[at].date, steps[at + 1].date))) / steps.length) * 100;
  /* 0375: a dashboard its owner keeps has no billing to show until Founders Doc invoices them. */
  const noBilling = self && !invoices.length;
  const attention: Attention[] = [
    ...deadlines.filter((d) => d.status === "overdue").map((d): Attention => ({ tone: "bad", icon: "alert", text: `${d.title} is overdue`, sub: `Was due ${day(d.due)} · ${relDays(daysUntil(d.due, today))}`, href: `${base}/deadlines` })),
    ...deadlines.filter((d) => d.status === "soon").map((d): Attention => ({ tone: "warn", icon: "calendar", text: `${d.title} due ${relDays(daysUntil(d.due, today))}`, sub: day(d.due), href: `${base}/deadlines` })),
    ...deadlines.filter((d) => d.status === "check").map((d): Attention => ({ tone: "info", icon: "info", text: `To confirm: ${d.title}`, sub: d.note, href: `${base}/deadlines` })),
    ...open.filter((i) => invoiceStatus(i, today) === "overdue").map((i): Attention => ({ tone: "bad", icon: "receipt", text: `${i.number} unpaid (${money(i.amount, i.currency)})`, sub: `Was due ${day(i.due)}`, href: `${base}/billing` })),
    ...requests.filter((r) => r.waitingOn === "fd" && requestAge(r, today).stale).map((r): Attention => ({ tone: "warn", icon: "clock", text: `${r.id} has had no update for ${requestAge(r, today).quiet} days`, sub: r.title, href: `${base}/requests` })),
    ...requests.filter((r) => r.waitingOn === "client").map((r): Attention => ({ tone: "info", icon: "inbox", text: `${r.id} is ${team ? "with the client" : "waiting on you"}: ${r.title}`, sub: `Since ${day(r.opened)}`, href: `${base}/requests` })),
    ...officerChecks(c)
      .filter((k) => k.ok === false)
      .map((k): Attention => ({ tone: "bad", icon: "users", text: k.label, sub: `${k.detail ?? ""} · ${k.rule}`, href: `${base}/people` })),
  ];

  const n = attention.length;
  const things = `${n} thing${n === 1 ? "" : "s"}`;
  const shortcuts: { href: string; icon: IconName; label: string; value: string; tone?: "bad" }[] = [
    { href: `${base}/people`, icon: "users", label: "People and shares", value: holders ? `${holders} shareholder${holders === 1 ? "" : "s"}` : "Directors and shareholders" },
    { href: `${base}/documents`, icon: "folder", label: "Documents", value: docs ? `${docs} document${docs === 1 ? "" : "s"}` : "Nothing uploaded yet" },
    ...(noBilling ? [] : [{ href: `${base}/billing`, icon: "receipt" as const, label: "Billing", value: owed.due + owed.overdue > 0 ? `${money(owed.due + owed.overdue, currency)} outstanding` : "Nothing to pay", tone: lateN ? ("bad" as const) : undefined }]),
    { href: `${base}/requests`, icon: "inbox", label: "Requests", value: requests.length ? `${requests.length} open` : "Nothing open" },
  ];

  return (
    <>
      <section className={`cs-hero${n ? "" : " clear"}`} aria-label="Where things stand">
        <div className="cs-hero-t">
          <span className="cs-hero-eye">{year ? year.label : "Overview"} at a glance</span>
          <h2>
            {n ? (
              <>
                <em>{things}</em> {n === 1 ? "needs" : "need"} {team ? "attention" : "your attention"}
              </>
            ) : (
              <>
                Everything is <em>in order</em>
              </>
            )}
          </h2>
          <p>{n ? (self || team ? "They are listed below, most urgent first." : "They are listed below, most urgent first. Founders Doc is looking after the rest.") : "Nothing is overdue and nothing is due in the next 30 days."}</p>
        </div>
        <div className="cs-hero-figs">
          {year && (
            <Link className="cs-hero-fig" href={`${base}/deadlines`}>
              <span className="cs-hero-ring">
                <svg viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r={R} className="track" />
                  {year.done > 0 && <circle cx="32" cy="32" r={R} className="prog" strokeDasharray={`${(year.done / year.total) * C} ${C}`} transform="rotate(-90 32 32)" />}
                </svg>
                <b>
                  {year.done}/{year.total}
                </b>
              </span>
              <span className="t">
                <small>Filings</small>
                <b>{year.done === year.total ? "All filed" : `${year.done} of ${year.total} filed`}</b>
                <span>{year.label}</span>
              </span>
            </Link>
          )}
          <Link className={`cs-hero-fig${next?.status === "overdue" ? " late" : ""}`} href={`${base}/deadlines`}>
            <span className="cs-leaf" aria-hidden="true">
              {next ? (
                <>
                  <b>{MONTHS[Number(next.due.slice(5, 7)) - 1]}</b>
                  <i>{Number(next.due.slice(8, 10))}</i>
                </>
              ) : (
                <i>
                  <Icon name="check" size={22} />
                </i>
              )}
            </span>
            <span className="t">
              <small>{next?.status === "overdue" ? "Overdue" : "Next deadline"}</small>
              <b>{next ? next.title.split(" – ")[0] : "All filed"}</b>
              <span>{next ? `${day(next.due)} · ${next.status === "check" ? "to confirm" : relDays(daysUntil(next.due, today))}` : "Nothing due this year"}</span>
            </span>
          </Link>
        </div>
      </section>

      <div className="cs-sum">
        {line && (
          <section className="cs-box cs-year">
            <div className="cs-box-h">
              <h3>Your {year ? year.label : "year"} filings</h3>
              <Link className="cs-more" href={`${base}/deadlines`}>
                All deadlines <Icon name="arrow" size={14} />
              </Link>
            </div>
            <div className="cs-linewrap">
              {nowAt !== null && (
                <span className="cs-now" style={{ left: `${nowAt}%` }}>
                  Today
                </span>
              )}
              <ol className="cs-line">
                {line.steps.map((s) => (
                  <li key={s.key} className={s.state}>
                    <span className="dot">
                      <Icon name={s.state === "done" ? "check" : s.state === "overdue" ? "alert" : (STEP_ICON[s.key] ?? "calendar")} size={16} />
                    </span>
                    <span className="t">{s.label}</span>
                    <span className="d">{day(s.date)}</span>
                    <span className="w">
                      {!s.deadline ? (
                        s.state === "past" ? "Closed" : relDays(daysUntil(s.date, today))
                      ) : s.deadline.status === "done" ? (
                        s.deadline.notRequired ? "Not required" : `Done ${day(s.deadline.done)}`
                      ) : (
                        <Who who={s.deadline.waitingOn} team={team} self={self} />
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        {n > 0 && (
          <section className="cs-box cs-todo">
            <div className="cs-todo-h">
              <h3>
                Needs attention <span className="cs-todo-n">{n}</span>
              </h3>
            </div>
            {attention.slice(0, SHOWN).map((a, i) => (
              <Link key={a.text} href={a.href} className={`cs-task ${a.tone}`}>
                <span className="n">{i + 1}</span>
                <span className="t">
                  <b>{a.text}</b>
                  {a.sub && <span>{a.sub}</span>}
                </span>
                <span className="cs-task-go">Review</span>
              </Link>
            ))}
            {n > SHOWN && <p className="cs-todo-more">and {n - SHOWN} more on their own pages</p>}
          </section>
        )}
      </div>

      <nav className="cs-short" aria-label="Shortcuts">
        {shortcuts.map((x) => (
          <Link key={x.href} href={x.href}>
            <span className="ic" aria-hidden="true">
              <Icon name={x.icon} size={18} />
            </span>
            <span className="t">
              <b>{x.label}</b>
              <span className={x.tone}>{x.value}</span>
            </span>
            <Icon name="arrow" size={15} className="cs-short-go" />
          </Link>
        ))}
      </nav>

      {self && (
        <section className="cs-box cs-esop slim">
          <div>
            <span className="cs-eyebrow">Company secretary</span>
            <h3>Would you like Founders Doc to take care of this for you?</h3>
            <p>You keep this dashboard yourself and nothing here is filed for you. As your company secretary, we prepare and lodge your AGM documents and annual return, and keep your registers up to date.</p>
          </div>
          <div className="cs-esop-cta">
            <a className="cs-btn gold" href="/fd-consult">
              Speak to us
            </a>
          </div>
        </section>
      )}

      {c.data.esopCard && (
        <section className="cs-box cs-esop slim">
          <div>
            <span className="cs-eyebrow">Employee share options</span>
            <h3>Keep your option plan on the Founders Doc ESOP dashboard</h3>
            <p>Your option holders, grants, vesting dates and certificates in one place.</p>
          </div>
          <div className="cs-esop-cta">
            <Link className="cs-btn gold" href="/esop-software">
              See how it works <Icon name="arrow" size={14} />
            </Link>
          </div>
        </section>
      )}

      <details className="cs-box cs-fold">
        <summary>
          <span>
            <Icon name="building" size={16} /> Company details
          </span>
          <Icon name="chevD" size={16} className="cs-fold-ch" />
        </summary>
        <dl className="cs-dl four">
          <div>
            <dt>Company type</dt>
            <dd>{c.companyType ?? "—"}</dd>
          </div>
          <div>
            <dt>Incorporated</dt>
            <dd>{day(c.incorporated)}</dd>
          </div>
          <div>
            <dt>Financial year end</dt>
            <dd>{fyeLabel(c.fye)}</dd>
          </div>
          <div>
            <dt>Share capital</dt>
            <dd>{c.data.shares ? `${c.data.shares.issued.toLocaleString("en-SG")} ${(c.data.shares.class ?? "ordinary").toLowerCase()} shares${c.data.shares.amount !== undefined ? ` · ${money(c.data.shares.amount, c.data.shares.currency)}` : ""}` : "—"}</dd>
          </div>
          <div className="full">
            <dt>Registered office</dt>
            <dd>{c.registeredOffice ?? "—"}</dd>
          </div>
        </dl>
        {edit && (
          <Link className="cs-more" href={`${base}/settings`}>
            <Icon name="edit" size={14} /> Edit in Settings
          </Link>
        )}
      </details>

      {promos.length > 0 && (
        <nav className="cs-also" aria-label="More from Founders Doc">
          <span>More from Founders Doc</span>
          {promos.map((p) => (
            <a key={p.key} href={p.href} target="_blank" rel="noreferrer" title={p.line}>
              <Icon name={p.icon} size={15} /> {p.name}
              <small>{p.kind}</small>
            </a>
          ))}
        </nav>
      )}
    </>
  );
}
