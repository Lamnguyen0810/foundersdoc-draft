"use client";

import { useState } from "react";
import { addRequest, advanceRequest, cancelRequest, updateRequest } from "@/lib/cosec/edit";
import { REQUEST_KINDS, REQUEST_STEPS, isOpen, nextStepLabel, requestAge, stepOf } from "@/lib/cosec/requests";
import type { CosecRequest } from "@/lib/cosec/types";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { ActionButton, Empty, Field, FormModal, RowMenu, Select, TextArea, str, useFile, type MenuItem } from "../../ui/kit";
import { day, money } from "../../ui/format";
import Who from "../../ui/Who";

/**
 * Requests (0370): each change the client asks for is a card that moves
 * through four steps (Received, In progress, With client for signing,
 * Completed) with the fee quoted and whose move it is.
 */

const feeOf = (f: FormData) => {
  const raw = str(f, "fee").replace(/[^\d.]/g, "");
  return raw ? Number(raw) : undefined;
};
const WHO: [string, string][] = [
  ["fd", "Founders Doc"],
  ["client", "The client"],
];

function Steps({ r }: { r: CosecRequest }) {
  const at = stepOf(r);
  const cancelled = r.status === "cancelled";
  return (
    <ol className={`cs-steps${cancelled ? " off" : ""}`} aria-label="Progress">
      {REQUEST_STEPS.map((s, i) => {
        const state = cancelled ? "todo" : r.status === "filed" || i < at ? "done" : i === at ? "now" : "todo";
        return (
          <li key={s.status} className={state} aria-current={state === "now" ? "step" : undefined}>
            <span className="dot">{state === "done" ? <Icon name="check" size={12} /> : i + 1}</span>
            <span className="lbl">{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Card({ r }: { r: CosecRequest }) {
  const { today, team } = useFile();
  const open = isOpen(r);
  const next = nextStepLabel(r);
  const closing = r.status === "signing";
  const age = requestAge(r, today);

  const advance: MenuItem = {
    label: next ? `Move to: ${next}` : "",
    icon: "arrow",
    render: (close) => (
      <FormModal
        title={`${r.id}: move to “${next}”`}
        intro={closing ? "The change is filed and done. A line is added to the history." : r.status === "in_progress" ? "The papers are with the client to sign. It shows as waiting on the client." : "We have started on it."}
        submit={closing ? "Mark completed" : "Move"}
        saved={closing ? "Request completed" : "Moved"}
        onClose={close}
        change={(f) => (c) => advanceRequest(c, r.id, str(f, "date"), str(f, "ref"))}
      >
        <Field label="Date" name="date" type="date" value={today} required />
        {closing && <Field label="Reference no. (optional)" name="ref" placeholder="e.g. ACRA transaction no." />}
      </FormModal>
    ),
  };
  const edit: MenuItem = {
    label: "Edit",
    icon: "edit",
    render: (close) => (
      <FormModal title={`Edit ${r.id}`} onClose={close} change={(f) => (c) => updateRequest(c, r.id, { title: str(f, "title"), detail: str(f, "detail"), fee: feeOf(f), waitingOn: str(f, "who") === "client" ? "client" : "fd" })}>
        <Field label="Title" name="title" value={r.title} required full />
        <TextArea label="Details (optional)" name="detail" value={r.detail} />
        <Field label="Fee quoted (S$, optional)" name="fee" value={r.fee} inputMode="decimal" hint="Leave empty if covered by the retainer." />
        <Select label="Waiting on" name="who" value={r.waitingOn} options={WHO} />
      </FormModal>
    ),
  };
  const cancel: MenuItem = {
    label: "Cancel request",
    icon: "x",
    danger: true,
    render: (close) => (
      <FormModal title={`Cancel ${r.id}?`} intro={`${r.title}. It stays on the file as cancelled.`} submit="Cancel request" danger onClose={close} change={(f) => (c) => cancelRequest(c, r.id, str(f, "date"))}>
        <Field label="Cancelled on" name="date" type="date" value={today} required />
      </FormModal>
    ),
  };

  return (
    <li className={`cs-req${open ? "" : " closed"}`}>
      <div className="cs-req-h">
        <span className="cs-req-id">{r.id}</span>
        <span className="cs-pill mute">{r.kind}</span>
        {open && <Who who={r.waitingOn} team={team} />}
        {age.stale && <span className="cs-pill warn">No update for {age.quiet} days</span>}
        {r.status === "cancelled" && <span className="cs-pill mute">Cancelled {day(r.closed)}</span>}
        {r.status === "filed" && <span className="cs-pill ok">Completed {day(r.closed)}</span>}
        <span className="cs-req-act">{open ? team ? <RowMenu primary={advance} items={[edit, cancel]} /> : <RowMenu anyone items={[cancel]} /> : null}</span>
      </div>
      <p className="cs-req-t">{r.title}</p>
      {r.detail && <p className="cs-note">{r.detail}</p>}
      <Steps r={r} />
      <p className="cs-req-f">
        <span>Received {day(r.opened)}</span>
        <span>{open ? `Open ${age.open} day${age.open === 1 ? "" : "s"}` : `Took ${age.open} day${age.open === 1 ? "" : "s"}`}</span>
        {open && r.updated && <span>Last update {day(r.updated)}</span>}
        <span>{r.fee !== undefined ? `Fee ${money(r.fee)}` : "No extra fee quoted"}</span>
        {r.ref && <span>Ref {r.ref}</span>}
      </p>
    </li>
  );
}

export default function Requests() {
  const { company: c, today, team, self } = useFile();
  const [tab, setTab] = useState<"open" | "closed">("open");
  const all = [...(c.data.requests ?? [])].sort((a, b) => b.opened.localeCompare(a.opened) || b.id.localeCompare(a.id));
  const open = all.filter(isOpen);
  const closed = all.filter((r) => !isOpen(r));
  const shown = tab === "open" ? open : closed;

  return (
    <>
      <PageHead title="Requests" desc={team ? (self ? "What this owner has asked Founders Doc to do. They keep the dashboard themselves." : "Changes the client has asked for, from request to filing.") : self ? "Ask Founders Doc to make a change for your company, and see where each request stands." : "Changes you have asked us to make, and where each one stands."}>
        {!team && (
          <ActionButton
            label="New request"
            anyone
            render={(close) => (
              <FormModal title="Send a request to Founders Doc" intro="Tell us what you need. We will contact you with a quote before any work starts; nothing is charged for sending a request." submit="Send" saved="Request sent" onClose={close} change={(f) => (x) => addRequest(x, { kind: str(f, "kind"), title: str(f, "title"), detail: str(f, "detail"), opened: today })}>
                <Select label="What for" name="kind" value={REQUEST_KINDS[0]} options={[...REQUEST_KINDS]} full />
                <Field label="Title (optional)" name="title" placeholder="e.g. Appoint Jane Tan as director" full />
                <TextArea label="Details (optional)" name="detail" placeholder="What you need, in a line or two" />
              </FormModal>
            )}
          />
        )}
        <ActionButton
          label="New request"
          teamOnly
          render={(close) => (
            <FormModal title="New request" submit="Add" saved="Request added" onClose={close} change={(f) => (x) => addRequest(x, { kind: str(f, "kind"), title: str(f, "title"), detail: str(f, "detail"), fee: feeOf(f), opened: str(f, "opened") })}>
              <Select label="What for" name="kind" value={REQUEST_KINDS[0]} options={[...REQUEST_KINDS]} />
              <Field label="Received on" name="opened" type="date" value={today} required />
              <Field label="Title (optional)" name="title" placeholder="e.g. Appoint Jane Tan as director" full hint="Left empty, the title is what it is for." />
              <TextArea label="Details (optional)" name="detail" placeholder="What the client asked for, in a line or two" />
              <Field label="Fee quoted (S$, optional)" name="fee" inputMode="decimal" hint="Leave empty if covered by the retainer." />
            </FormModal>
          )}
        />
      </PageHead>

      <div className="cs-tabs" role="tablist" aria-label="Show">
        {(
          [
            ["open", "Open", open.length],
            ["closed", "Closed", closed.length],
          ] as const
        ).map(([k, l, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : undefined} onClick={() => setTab(k)}>
            {l} <span>{n}</span>
          </button>
        ))}
      </div>

      {shown.length ? (
        <ul className="cs-reqs">
          {shown.map((r) => (
            <Card key={r.id} r={r} />
          ))}
        </ul>
      ) : (
        <section className="cs-box">
          <Empty icon="inbox" title={tab === "open" ? "No open requests" : "No closed requests yet"}>
            {tab === "open" ? (team ? "When the client asks for a change (a new director, a share transfer, a new address), add it here and track it to filing." : self ? "Need a new director, a share transfer or a new Bizfile? Send a request and we will come back to you with a quote." : undefined) : undefined}
          </Empty>
        </section>
      )}
    </>
  );
}
