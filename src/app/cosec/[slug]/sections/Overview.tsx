"use client";

import Link from "next/link";
import { daysUntil, deadlinesFor, invoiceStatus, nextDeadline, yearTimeline } from "@/lib/cosec/deadlines";
import { REQUEST_STEPS, openRequests, requestAge, stepOf } from "@/lib/cosec/requests";
import { officerChecks, current } from "@/lib/cosec/checks";
import { addNote } from "@/lib/cosec/edit";
import Icon, { type IconName } from "../../ui/Icon";
import { ActionButton, Field, FormModal, str, useFile } from "../../ui/kit";
import { day, fyeLabel, money, relDays } from "../../ui/format";
import Who from "../../ui/Who";
import AskBar from "../../ui/AskBar";

/** The client's overview (0368): the numbers, what needs attention, what is next, what happened lately. */

type Attention = { tone: "bad" | "warn" | "info"; icon: IconName; text: string; sub?: string; href: string };

export default function Overview() {
  const { company: c, today, team } = useFile();
  const base = `/cosec/${c.slug}`;
  const deadlines = deadlinesFor(c, today);
  const next = nextDeadline(deadlines);
  const invoices = c.data.invoices ?? [];
  const open = invoices.filter((i) => invoiceStatus(i, today) !== "paid");
  const outstanding = open.reduce((n, i) => n + i.amount, 0);
  const lastDone = deadlines.filter((d) => d.done && !d.notRequired).sort((a, b) => (a.done ?? "").localeCompare(b.done ?? "")).pop();
  const people = current(c.data.people);
  const line = yearTimeline(deadlines, today);
  const requests = openRequests(c);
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

  const cards: { href: string; k: string; big: string; s: string; dark?: boolean; alert?: boolean }[] = [
    { href: `${base}/deadlines`, k: "Next deadline", big: next ? day(next.due) : "None", s: next ? `${next.title} · ${relDays(daysUntil(next.due, today))}` : "All filings done", dark: true },
    { href: `${base}/deadlines`, k: "Last filed", big: lastDone ? day(lastDone.done) : "—", s: lastDone?.title ?? "Nothing filed yet" },
    { href: `${base}/billing`, k: "Outstanding", big: open.length ? money(outstanding) : "All paid", s: open.length ? `${open.length} invoice${open.length === 1 ? "" : "s"} open` : `${invoices.length} invoice${invoices.length === 1 ? "" : "s"} in total`, alert: open.some((i) => invoiceStatus(i, today) === "overdue") },
    { href: `${base}/people`, k: "Officers", big: String(people.length), s: `${people.filter((p) => /director/i.test(p.role)).length} director(s) · ${people.filter((p) => /secretary/i.test(p.role)).length} secretary` },
  ];

  return (
    <>
      <AskBar />
      <section className="cs-cards">
        {cards.map((x) => (
          <Link key={x.k} href={x.href} className={`cs-card link${x.dark ? " dark" : ""}${x.alert ? " alert" : ""}`}>
            <p className="k">{x.k}</p>
            <p className="big">{x.big}</p>
            <p className="s">{x.s}</p>
            <Icon name="arrow" className="cs-card-go" />
          </Link>
        ))}
      </section>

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
                    <Who who={s.deadline.waitingOn} team={team} />
                  )}
                </span>
              </li>
            ))}
          </ol>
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

      <div className="cs-grid">
        <section className="cs-box">
          <div className="cs-box-h">
            <h3>Company</h3>
            {team && (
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
