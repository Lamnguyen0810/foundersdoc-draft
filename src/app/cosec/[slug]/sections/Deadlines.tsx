"use client";

import { useMemo, useState } from "react";
import { daysUntil, deadlinesFor, forViewer, type Deadline } from "@/lib/cosec/deadlines";
import { markFilingDone, markNotRequired, reopenFiling, setExtension, setToConfirm, setWaitingOn } from "@/lib/cosec/edit";
import { deadlinesIcs } from "@/lib/cosec/ics";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { Empty, Field, FormModal, RowMenu, str, useFile, type MenuItem } from "../../ui/kit";
import { day, relDays, statusOf } from "../../ui/format";
import Who from "../../ui/Who";

/** Deadlines and filings (0368): by financial year, with the team's actions on each row. */

type Filter = "open" | "done" | "all";

export default function Deadlines() {
  const { company: c, today, team, self, edit } = useFile();
  /* 0394: a client never sees the team's "to confirm" notes */
  const all = useMemo(() => forViewer(deadlinesFor(c, today), team || self), [c, today, team, self]);
  const [filter, setFilter] = useState<Filter>("open");
  const shown = all.filter((d) => (filter === "open" ? d.status !== "done" : filter === "done" ? d.status === "done" : true));
  const years = Array.from(new Set(shown.map((d) => d.fye))).sort();
  const counts = { open: all.filter((d) => d.status !== "done").length, done: all.filter((d) => d.status === "done").length, all: all.length };

  function download() {
    const ics = deadlinesIcs(`${c.name} – cosec deadlines`, all.filter((d) => d.status !== "done").map((deadline) => ({ company: c, deadline })), new Date().toISOString());
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${c.slug}-cosec-deadlines.ics` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <PageHead title="Deadlines and filings" desc={edit ? "Worked out from the financial year end. Mark each one when it is filed." : "Your company’s filing deadlines, worked out from its financial year end, and what has been filed."}>
        <button type="button" className="cs-btn" onClick={download} disabled={!counts.open}>
          <Icon name="download" /> Add to calendar
        </button>
      </PageHead>

      <div className="cs-tabs" role="tablist" aria-label="Show">
        {(
          [
            ["open", "To do"],
            ["done", "Done"],
            ["all", "All"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? "on" : undefined} onClick={() => setFilter(k)}>
            {l} <span>{counts[k]}</span>
          </button>
        ))}
      </div>

      {years.map((fye) => (
        <section className="cs-box flush" key={fye}>
          <div className="cs-box-h">
            <h3>FY{fye.slice(0, 4)}</h3>
            <span className="cs-note">Year ending {day(fye)}</span>
          </div>
          <div className="cs-table">
            <table>
              <thead>
                <tr>
                  <th>Due</th>
                  <th>Filing</th>
                  <th className="cs-rule">Rule</th>
                  {!self && <th className="cs-rule">Waiting on</th>}
                  <th>Status</th>
                  <th className="act" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {shown
                  .filter((d) => d.fye === fye)
                  .map((d) => (
                    <Row key={`${d.fye}-${d.kind}`} d={d} />
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {!years.length && (
        <section className="cs-box">
          <Empty icon="check" title={filter === "open" ? "Nothing to do" : "Nothing here yet"}>
            {filter === "open" ? "Every filing worked out so far is done." : "Filings marked done show here."}
          </Empty>
        </section>
      )}
      <p className="cs-note small">
        AGM within 6 months of the FYE (s 175 Companies Act) · annual return within 7 months (s 197) · ECI within 3 months (IRAS) · Form C-S / C by 30 November of the Year of Assessment (IRAS). {self ? "These are the usual dates, worked out from the financial year end. Check each one against ACRA and IRAS: Founders Doc has not reviewed this dashboard." : "The team confirms each date."}
      </p>
    </>
  );
}

function Row({ d }: { d: Deadline }) {
  const { today, team, self } = useFile();
  const st = statusOf(d);
  const left = daysUntil(d.due, today);
  const id = `${d.fye}-${d.kind}`;

  const done: MenuItem = {
    label: "Mark done",
    icon: "check",
    render: (close) => (
      <FormModal title={`Mark done: ${d.title}`} submit="Mark done" saved="Marked done" onClose={close} change={(f) => (c) => markFilingDone(c, d.fye, d.kind, str(f, "date"), str(f, "note"), str(f, "ref"))}>
        <Field label="Done on" name="date" type="date" value={today} required />
        <Field label="Reference no. (optional)" name="ref" placeholder="e.g. ACRA transaction no." />
        <Field label="Note (optional)" name="note" value={d.note} placeholder="e.g. Filed with ACRA, ack. no. on file" full />
      </FormModal>
    ),
  };
  const notReq: MenuItem = {
    label: "Not required",
    icon: "x",
    render: (close) => (
      <FormModal title={`Not required: ${d.title}`} intro="It will count as done and show “Not required”." submit="Save" onClose={close} change={(f) => (c) => markNotRequired(c, d.fye, d.kind, str(f, "date"), str(f, "note"))}>
        <Field label="Date" name="date" type="date" value={today} required />
        <Field label="Why" name="note" placeholder={d.kind === "eci" ? "e.g. Revenue under S$5m and nil ECI – not required" : "e.g. Dormant company – exempt"} full />
      </FormModal>
    ),
  };
  const confirm: MenuItem = {
    label: d.status === "check" ? "Clear “To confirm”" : "Flag “To confirm”",
    icon: "info",
    render: (close) => (
      <FormModal
        title={d.status === "check" ? `Clear the flag: ${d.title}` : `To confirm: ${d.title}`}
        intro={d.status === "check" ? "It will count again as a normal deadline." : "Use this when you do not yet know whether it was filed. It will not show as overdue until checked."}
        onClose={close}
        change={(f) => (c) => setToConfirm(c, d.fye, d.kind, d.status !== "check", str(f, "note"))}
      >
        {d.status !== "check" && <Field label="What to check" name="note" placeholder="e.g. Ask the accountant whether the C-S was filed" full />}
      </FormModal>
    ),
  };
  const toClient = d.waitingOn !== "client";
  const who: MenuItem = {
    label: toClient ? "Waiting on client" : "Back with Founders Doc",
    icon: toClient ? "user" : "building",
    render: (close) => (
      <FormModal
        title={toClient ? `Waiting on the client: ${d.title}` : `Back with Founders Doc: ${d.title}`}
        intro={toClient ? "Use this when the client has to send or sign something first. They will see it as “On you”." : "The client has done their part; it is ours again."}
        onClose={close}
        change={(f) => (c) => setWaitingOn(c, d.fye, d.kind, toClient ? "client" : "fd", str(f, "note"))}
      >
        <Field label={toClient ? "What we need from them" : "Note (optional)"} name="note" value={d.note} placeholder={toClient ? "e.g. Management accounts to 30 June" : ""} full />
      </FormModal>
    ),
  };
  const extend: MenuItem = {
    label: d.wasDue ? "Change the extension" : "Extension of time",
    icon: "calendar",
    render: (close) => (
      <FormModal
        title={`Extension of time: ${d.title}`}
        intro={`Usual due date: ${day(d.wasDue ?? d.due)}. Enter the new date ACRA or IRAS has approved. Leave it empty to go back to the usual date.`}
        onClose={close}
        change={(f) => (c) => setExtension(c, d.fye, d.kind, str(f, "to"), str(f, "note"))}
      >
        <Field label="New due date" name="to" type="date" value={d.wasDue ? d.due : ""} />
        <Field label="Note (optional)" name="note" value={d.note} placeholder="e.g. EOT approved by ACRA on 2 Dec" full />
      </FormModal>
    ),
  };
  const reopen: MenuItem = {
    label: "Reopen",
    icon: "undo",
    render: (close) => <FormModal title={`Reopen: ${d.title}`} intro="It will count as not done again. A line is added to the history." submit="Reopen" onClose={close} change={() => (c) => reopenFiling(c, d.fye, d.kind)} />,
  };

  return (
    <tr className={d.status} id={id}>
      <td className="nowrap">
        <b className="cs-date">{day(d.due)}</b>
        {d.status !== "done" && d.status !== "check" && <span className={`cs-sub ${left < 0 ? "bad" : left <= 30 ? "warn" : ""}`}>{relDays(left)}</span>}
      </td>
      <td>
        {d.title}
        {d.status !== "done" && d.waitingOn === "client" && (
          <span className="cs-only-m">
            <Who who="client" team={team} self={self} />
          </span>
        )}
        {d.done && (
          <span className="cs-sub">
            {d.notRequired ? "Closed" : "Done"} {day(d.done)}
            {d.ref ? ` · Ref ${d.ref}` : ""}
          </span>
        )}
        {d.wasDue && d.status !== "done" && <span className="cs-sub">Extended from {day(d.wasDue)}</span>}
        {d.note && <span className="cs-sub">{d.note}</span>}
      </td>
      <td className="cs-rule">{d.rule}</td>
      {!self && <td className="cs-rule">{d.status === "done" ? "—" : <Who who={d.waitingOn} team={team} />}</td>}
      <td>
        <span className={`cs-pill ${st.cls}`}>{st.label}</span>
      </td>
      <td className="act">{d.byRule ? <span className="cs-sub">Set in Settings</span> : d.status === "done" ? <RowMenu items={[reopen]} /> : <RowMenu primary={done} items={self ? [extend, notReq, confirm] : [who, extend, notReq, confirm]} />}</td>
    </tr>
  );
}
