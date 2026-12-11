"use client";

import { useState } from "react";
import Link from "next/link";
import { current } from "@/lib/cosec/checks";
import { removeRegisterEntry, saveController, saveNomineeDirector, saveNomineeShareholder } from "@/lib/cosec/edit";
import { registerTables, registersHtml, registersOf, type RegisterKey } from "@/lib/cosec/registers";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { ActionButton, Empty, Field, FormModal, RowMenu, Select, str, useFile } from "../../ui/kit";
import { day } from "../../ui/format";

/**
 * Registers (0370): directors, secretaries and members (from the People
 * page), and the three the company keeps itself: registrable controllers,
 * nominee directors, nominee shareholders. Download as Excel, or print / PDF.
 */

type Own = "controllers" | "nomineeDirectors" | "nomineeShareholders";
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const cell = (v: string | number) => (typeof v === "string" && ISO.test(v) ? day(v) : v === "" ? "—" : typeof v === "number" ? v.toLocaleString("en-SG") : v);
const sharesOf = (f: FormData) => {
  const raw = str(f, "shares").replace(/[,\s]/g, "");
  return raw ? Number(raw) : undefined;
};

function EntryForm({ reg, i, onClose }: { reg: Own; i: number | null; onClose: () => void }) {
  const { company: c } = useFile();
  const directors = current(c.data.people).filter((p) => /director/i.test(p.role)).map((p) => p.name);
  const holders = (c.data.shareholders ?? []).map((h) => h.name);
  const withOwn = (list: string[], own?: string) => (own && !list.includes(own) ? [own, ...list] : list);

  if (reg === "controllers") {
    const x = i === null ? undefined : c.data.controllers?.[i];
    return (
      <FormModal
        title={x ? `Edit ${x.name}` : "Add a registrable controller"}
        intro="A person or company with significant control, e.g. more than 25% of the shares or votes. No ID numbers or addresses are kept here."
        submit={x ? "Save" : "Add"}
        onClose={onClose}
        change={(f) => (co) => saveController(co, i, { name: str(f, "name"), kind: str(f, "kind") === "Corporate" ? "Corporate" : "Individual", nature: str(f, "nature"), since: str(f, "since") || undefined, ceased: str(f, "ceased") || undefined, confirmed: str(f, "confirmed") === "yes" })}
      >
        <Field label="Name" name="name" value={x?.name} list="cs-holders" required full />
        <datalist id="cs-holders">
          {holders.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <Select label="Type" name="kind" value={x?.kind ?? "Individual"} options={["Individual", "Corporate"]} />
        <Select
          label="Confirmed by the controller?"
          name="confirmed"
          value={x?.confirmed ? "yes" : ""}
          options={[
            ["", "Not yet"],
            ["yes", "Yes"],
          ]}
          hint="s 386AF(9): unconfirmed particulars carry a note."
        />
        <Field label="Nature of control" name="nature" value={x?.nature} placeholder="e.g. Holds more than 25% of the shares" full />
        <Field label="From" name="since" type="date" value={x?.since} />
        <Field label="Ceased (if no longer a controller)" name="ceased" type="date" value={x?.ceased} />
      </FormModal>
    );
  }
  if (reg === "nomineeDirectors") {
    const x = i === null ? undefined : c.data.nomineeDirectors?.[i];
    const opts = withOwn(directors, x?.director);
    return (
      <FormModal
        title={x ? `Edit ${x.director}` : "Add a nominee director"}
        intro="A director who acts on the directions of someone else (the nominator)."
        submit={x ? "Save" : "Add"}
        onClose={onClose}
        change={(f) => (co) => saveNomineeDirector(co, i, { director: str(f, "director"), nominator: str(f, "nominator"), since: str(f, "since") || undefined, ceased: str(f, "ceased") || undefined })}
      >
        {opts.length ? <Select label="Director" name="director" value={x?.director ?? opts[0]} options={opts} full /> : <Field label="Director" name="director" required full />}
        <Field label="Nominator (who they act for)" name="nominator" value={x?.nominator} required full />
        <Field label="From" name="since" type="date" value={x?.since} />
        <Field label="Ceased (if ended)" name="ceased" type="date" value={x?.ceased} />
      </FormModal>
    );
  }
  const x = i === null ? undefined : c.data.nomineeShareholders?.[i];
  const opts = withOwn(holders, x?.shareholder);
  return (
    <FormModal
      title={x ? `Edit ${x.shareholder}` : "Add a nominee shareholder"}
      intro="A shareholder who holds shares for someone else (the nominator)."
      submit={x ? "Save" : "Add"}
      onClose={onClose}
      change={(f) => (co) => saveNomineeShareholder(co, i, { shareholder: str(f, "shareholder"), nominator: str(f, "nominator"), shares: sharesOf(f), since: str(f, "since") || undefined, ceased: str(f, "ceased") || undefined })}
    >
      {opts.length ? <Select label="Shareholder" name="shareholder" value={x?.shareholder ?? opts[0]} options={opts} full /> : <Field label="Shareholder" name="shareholder" required full />}
      <Field label="Nominator (who they hold for)" name="nominator" value={x?.nominator} required full />
      <Field label="Shares held as nominee (optional)" name="shares" value={x?.shares} inputMode="numeric" />
      <Field label="From" name="since" type="date" value={x?.since} />
      <Field label="Ceased (if ended)" name="ceased" type="date" value={x?.ceased} />
    </FormModal>
  );
}

const ADD: Record<Own, string> = { controllers: "Add controller", nomineeDirectors: "Add nominee director", nomineeShareholders: "Add nominee shareholder" };

export default function Registers() {
  const { company: c, today, edit: team } = useFile();
  const registers = registersOf(c);
  const [tab, setTab] = useState<RegisterKey>("directors");
  const [edit, setEdit] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const r = registers.find((x) => x.key === tab) ?? registers[0];
  const own = r.editable ? (r.key as Own) : null;

  async function excel() {
    setBusy(true);
    try {
      const [{ default: JSZip }, { writeXlsx }] = await Promise.all([import("jszip"), import("@/lib/onpoint/xlsxWrite")]);
      const blob = await writeXlsx<Blob>(new JSZip(), registerTables(c));
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement("a"), { href: url, download: `${c.slug}-registers-${today}.xlsx` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setBusy(false);
    }
  }
  function print() {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(registersHtml(c, day(today)));
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  }

  return (
    <>
      <PageHead title="Registers" desc="The company's registers as they stand today. Download them for the bank, an investor or the auditor.">
        <button type="button" className="cs-btn" onClick={print}>
          <Icon name="print" /> Print / PDF
        </button>
        <button type="button" className="cs-btn" onClick={() => void excel()} disabled={busy}>
          <Icon name="download" /> {busy ? "Preparing…" : "Download Excel"}
        </button>
      </PageHead>

      <div className="cs-tabs scroll" role="tablist" aria-label="Register">
        {registers.map((x) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            aria-selected={tab === x.key}
            className={tab === x.key ? "on" : undefined}
            onClick={() => {
              setTab(x.key);
              setEdit(null);
            }}
          >
            {x.title.replace(/^Register of /, "").replace(/^./, (ch) => ch.toUpperCase())} <span>{x.rows.length}</span>
          </button>
        ))}
      </div>

      <section className="cs-box flush">
        <div className="cs-box-h">
          <h3>
            <Icon name="book" /> {r.title}
          </h3>
          <span className="cs-head-act">
            {r.rule && <span className="cs-note">{r.rule}</span>}
            {own ? (
              <ActionButton label={ADD[own]} small render={(close) => <EntryForm reg={own} i={null} onClose={close} />} />
            ) : (
              team && (
                <Link className="cs-more" href={`/cosec/${c.slug}/people`}>
                  <Icon name="edit" size={14} /> Edit on People and shares
                </Link>
              )
            )}
          </span>
        </div>
        {r.rows.length ? (
          <div className="cs-table">
            <table>
              <thead>
                <tr>
                  {r.columns.map((col) => (
                    <th key={col} className={/Shares|Holding/.test(col) ? "num" : undefined}>
                      {col}
                    </th>
                  ))}
                  {own && <th className="act" aria-label="Actions" />}
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row, i) => (
                  <tr key={`${r.key}-${i}`} className={`${own && team ? "click" : ""}${row.includes("Ceased") ? " dim" : ""}`} onClick={own && team ? () => setEdit(i) : undefined}>
                    {row.map((v, k) => (
                      <td key={r.columns[k]} className={/Shares|Holding/.test(r.columns[k]) ? "num" : undefined}>
                        {k === 0 ? <b>{cell(v)}</b> : v === "Current" || v === "Yes" ? <span className="cs-pill ok">{v}</span> : v === "Ceased" ? <span className="cs-pill mute">{v}</span> : v === "Not yet confirmed" ? <span className="cs-pill warn">{v}</span> : cell(v)}
                      </td>
                    ))}
                    {own && (
                      <td className="act">
                        <RowMenu
                          primary={{ label: "Edit", icon: "edit", render: (close) => <EntryForm reg={own} i={i} onClose={close} /> }}
                          items={[{ label: "Remove (entered by mistake)", icon: "trash", danger: true, render: (close) => <FormModal title="Remove this entry?" intro="Only for an entry made by mistake. To end one, edit it and add the date it ceased." submit="Remove" danger onClose={close} change={() => (co) => removeRegisterEntry(co, own, i)} /> }]}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon="book" title="Nil">
            {r.empty}
          </Empty>
        )}
      </section>
      <p className="cs-note small">Identification numbers and addresses are kept on the statutory file, not on this dashboard. The register of controllers is not open to the public (s 386AF(11) Companies Act).</p>

      {own && edit !== null && <EntryForm reg={own} i={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
