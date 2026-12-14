"use client";

import { useState } from "react";
import { addNote, removeNote } from "@/lib/cosec/edit";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { ActionButton, Empty, Field, FormModal, RowMenu, str, useFile } from "../../ui/kit";
import { day, MONTH_NAMES } from "../../ui/format";

/** History (0368): what happened on the file, newest first, by month. */

export default function History() {
  const { company: c, today, team } = useFile();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const all = (c.data.history ?? []).map((e, i) => ({ e, i })).sort((a, b) => b.e.date.localeCompare(a.e.date) || b.i - a.i);
  const shown = all.filter(({ e }) => !needle || e.text.toLowerCase().includes(needle));
  const months = Array.from(new Set(shown.map(({ e }) => e.date.slice(0, 7))));

  return (
    <>
      <PageHead title="History" desc={team ? "Everything done on this file. The client sees this too, so keep it factual." : "Everything done on your company’s file, newest first."}>
        <ActionButton
          label="Add entry"
          render={(close) => (
            <FormModal title="Add to the history" submit="Add" onClose={close} change={(f) => (x) => addNote(x, str(f, "text"), str(f, "date"))}>
              <Field label="What happened" name="text" placeholder="e.g. Reminder sent for the FY2027 accounts" required full />
              <Field label="Date" name="date" type="date" value={today} required />
            </FormModal>
          )}
        />
      </PageHead>

      {all.length > 3 && (
        <div className="cs-toolbar">
          <label className="cs-search">
            <Icon name="search" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the history" aria-label="Search the history" />
          </label>
        </div>
      )}

      {months.map((m) => (
        <section className="cs-box" key={m}>
          <div className="cs-box-h">
            <h3>
              {MONTH_NAMES[Number(m.slice(5)) - 1]} {m.slice(0, 4)}
            </h3>
          </div>
          <ol className="cs-hist">
            {shown
              .filter(({ e }) => e.date.startsWith(m))
              .map(({ e, i }) => (
                <li key={`${e.date}-${i}`}>
                  <span className="cs-hist-d">{day(e.date)}</span>
                  <span className="cs-hist-t">{e.text}</span>
                  {team && e.by && (
                    <span className="cs-by" title="Changed by (team only)">
                      {e.by}
                    </span>
                  )}
                  <RowMenu items={[{ label: "Delete entry", icon: "trash", danger: true, render: (close) => <FormModal title="Delete this entry?" intro={e.text} submit="Delete" danger onClose={close} change={() => (x) => removeNote(x, i)} /> }]} />
                </li>
              ))}
          </ol>
        </section>
      ))}
      {!shown.length && (
        <section className="cs-box">
          <Empty icon="clock" title={all.length ? "Nothing matches" : "Nothing yet"} />
        </section>
      )}
    </>
  );
}
