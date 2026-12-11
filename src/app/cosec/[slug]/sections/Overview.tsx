"use client";

import Link from "next/link";
import { daysUntil, deadlinesFor, invoiceStatus, yearTimeline } from "@/lib/cosec/deadlines";
import { REQUEST_STEPS, openRequests, requestAge, stepOf } from "@/lib/cosec/requests";
import { officerChecks } from "@/lib/cosec/checks";
import { addNote } from "@/lib/cosec/edit";
import { promosFor } from "@/lib/cosec/promo";
import Icon, { type IconName } from "../../ui/Icon";
import { ActionButton, Field, FormModal, str, useFile } from "../../ui/kit";
import { day, fyeLabel, money, relDays } from "../../ui/format";
import Who from "../../ui/Who";
import AskBar from "../../ui/AskBar";
import ClientCharts from "../../ui/ClientCharts";

/** The client's overview (0368): the numbers, what needs attention, what is next, what happened lately. */

type Attention = { tone: "bad" | "warn" | "info"; icon: IconName; text: string; sub?: string; href: string };

export default function Overview() {
  const { company: c, today, team, edit, self } = useFile();
  const base = `/cosec/${c.slug}`;
  const deadlines = deadlinesFor(c, today);
  const invoices = c.data.invoices ?? [];
  const open = invoices.filter((i) => invoiceStatus(i, today) !== "paid");
  const line = yearTimeline(deadlines, today);
  const requests = openRequests(c);
  const promos = promosFor(c);
  const recent = (c.data.history ?? [])
    .map((e, i) => ({ ...e, i }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.i - a.i)
    .slice(0, 5);

  const attention: Attention[] = [
    ...deadlines.filter((d) => d.status === "overdue").map((d): Attention => ({ tone: "bad", icon: "alert", text: `${d.title} is overdue`, sub: `Was due ${day(d.due)} · ${relDays(daysUntil(d.due, today))}`, href: `${base}/deadlines` })),
    ...deadlines.filter((d) => d.status === "soon").map((d): Attention => ({ tone: "warn", icon: "calendar", text: `${d.title} due ${relDays(daysUntil(d.due, today))}`, sub: day(d.due), href: `${base}/deadlines` })),
    ...deadlines.filter((d) => d.status === "check").map((d): Attention => ({ tone: "info", icon: "info", text: `To confirm: ${d.title}`, sub: d.note, href: `${base}/deadlines` })),
    ...open.filter((i) => invoiceStatus(i, today) === "overdue").map((i): Attention => ({ tone: "bad", icon: "receipt", text: `${i.number} unpaid (${money(i.amount, i.currency)})`, sub: `Was due ${day(i.due)}`, href: `${base}/billing` })),
    ...requests.filter((r) => r.waitingOn === "fd" && requestAge(r, today).stale).map((r): Attention => ({ tone: "warn", icon: "clock", text: `${r.id} has had no update for ${requestAge(r, today).quiet} days`, sub: r.title, href: `${base}/requests` })),
    ...requests.filter((r) => r.waitingOn === "client").map((r): Attention => ({ tone: "info", icon: "inbox", text: `${r.id} is with the client: ${r.title}`, sub: `Since ${day(r.opened)}`, href: `${base}/requests` })),
    ...officerChecks(c)
      .filter((k) => k.ok === false)
      .map((k): Attention => ({ tone: "bad", icon: "users", text: k.label, sub: `${k.detail ?? ""} · ${k.rule}`, href: `${base}/people` })),
  ];

  return (
    <>
      <AskBar />
      {line && (
        <section className="cs-box">
          <div className="cs-box-h">
            <h3>FY{line.fye.slice(0, 4)} at a glance</h3>
            <Link className="cs-more" href={`${base}/deadlines`}>
              All deadlines <Icon name="arrow" size={14} />
            </Link>
          </div>
          <ol className="cs-line">
            {line.steps.map((s) => (
              <li key={s.key} className={s.state}>
                <span className="dot">{s.state === "done" ? <Icon name="check" size={13} /> : s.state === "overdue" ? <Icon name="alert" size={13} /> : null}</span>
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
        </section>
      )}

      <ClientCharts />

      {self && (
        <section className="cs-box cs-esop">
          <div>
            <span className="cs-eyebrow">Company secretary</span>
            <h3>Would you like Founders Doc to take care of this for you?</h3>
            <p>You keep this dashboard yourself: the dates are worked out from your financial year end and nothing here is filed for you. As your company secretary, we prepare and lodge your AGM documents and annual return, and keep your registers up to date.</p>
          </div>
          <div className="cs-esop-cta">
            <a className="cs-btn gold" href="/fd-consult">
              Speak to us
            </a>
            <Link className="cs-btn" href={`${base}/requests`}>
              Send a request
            </Link>
          </div>
        </section>
      )}

      {c.data.esopCard && (
        <section className="cs-box cs-esop">
          <div>
            <span className="cs-eyebrow">Employee share options</span>
            <h3>Keep your option plan on the Founders Doc ESOP dashboard</h3>
            <p>Your option holders, grants, vesting dates and certificates in one place, alongside the company records we already keep for you.</p>
            <ul>
              {["Register of option holders", "Vesting dates worked out for you", "Reminders before each vesting", "Approvals and certificates signed online"].map((t) => (
                <li key={t}>
                  <Icon name="check" size={14} /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="cs-esop-cta">
            <Link className="cs-btn gold" href="/esop-software">
              See how it works <Icon name="arrow" size={14} />
            </Link>
            <a className="cs-btn" href="/fd-consult">
              Speak to us
            </a>
          </div>
        </section>
      )}

      <div className="cs-grid">
        <section className="cs-box">
          <div className="cs-box-h">
            <h3>Needs attention</h3>
            {attention.length > 0 && <span className="cs-badge-l">{attention.length}</span>}
          </div>
          {attention.length ? (
            <ul className="cs-attn">
              {attention.map((a) => (
                <li key={a.text} className={a.tone}>
                  <Link href={a.href}>
                    <span className="cs-attn-ic">
                      <Icon name={a.icon} size={15} />
                    </span>
                    <span>
                      <b>{a.text}</b>
                      {a.sub && <span className="cs-sub">{a.sub}</span>}
                    </span>
                    <Icon name="arrow" className="cs-go" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="cs-allgood">
              <Icon name="check" /> All in order. Nothing overdue, nothing due in the next 30 days.
            </p>
          )}
        </section>

        <section className="cs-box">
          <div className="cs-box-h">
            <h3>Open requests</h3>
            <Link className="cs-more" href={`${base}/requests`}>
              All requests <Icon name="arrow" size={14} />
            </Link>
          </div>
          <ul className="cs-mini">
            {requests.slice(0, 4).map((r) => (
              <li key={r.id}>
                <span className="cs-mini-d id">
                  <b>{r.id}</b>
                  <span>
                    {stepOf(r) + 1} of {REQUEST_STEPS.length}
                  </span>
                </span>
                <span className="cs-mini-t">
                  {r.title}
                  <span className="cs-sub">{REQUEST_STEPS[stepOf(r)].label}</span>
                </span>
                <Who who={r.waitingOn} team={team} />
              </li>
            ))}
            {!requests.length && <li className="cs-empty">No open requests.</li>}
          </ul>
        </section>
      </div>

      {promos.length > 0 && (
        <section className="cs-box cs-promos" aria-label="More from Founders Doc">
          <div className="cs-box-h">
            <h3>More from Founders Doc</h3>
            <span className="cs-note">Other ways we can help your company</span>
          </div>
          <ul>
            {promos.map((p) => (
              <li key={p.key}>
                <a href={p.href} target="_blank" rel="noreferrer">
                  <span className="cs-promo-ic">
                    <Icon name={p.icon} size={18} />
                  </span>
                  <span className="cs-promo-t">
                    <b>{p.name}</b>
                    <small>{p.kind}</small>
                  </span>
                  <span className="cs-promo-l">{p.line}</span>
                  <span className="cs-promo-go">
                    {p.cta} <Icon name="arrow" size={14} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="cs-grid">
        <section className="cs-box">
          <div className="cs-box-h">
            <h3>Company</h3>
            {edit && (
              <Link className="cs-more" href={`${base}/settings`}>
                <Icon name="edit" size={14} /> Edit
              </Link>
            )}
          </div>
          <dl className="cs-dl">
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
        </section>

        <section className="cs-box">
          <div className="cs-box-h">
            <h3>Recent activity</h3>
            <span className="cs-head-act">
              <ActionButton
                label="Add"
                variant="plain"
                small
                render={(close) => (
                  <FormModal title="Add to the history" submit="Add" onClose={close} change={(f) => (x) => addNote(x, str(f, "text"), str(f, "date"))}>
                    <Field label="What happened" name="text" placeholder="e.g. Reminder sent for the FY2027 accounts" required full />
                    <Field label="Date" name="date" type="date" value={today} required />
                  </FormModal>
                )}
              />
              <Link className="cs-more" href={`${base}/history`}>
                All <Icon name="arrow" size={14} />
              </Link>
            </span>
          </div>
          <ol className="cs-hist compact">
            {recent.map((e) => (
              <li key={`${e.date}-${e.i}`}>
                <span className="cs-hist-d">{day(e.date)}</span>
                <span className="cs-hist-t">{e.text}</span>
              </li>
            ))}
            {!recent.length && <li className="cs-empty">Nothing yet.</li>}
          </ol>
        </section>
      </div>
    </>
  );
}
