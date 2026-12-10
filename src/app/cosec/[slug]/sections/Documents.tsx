"use client";

import { useState } from "react";
import { addDocument, removeDocument, updateDocument } from "@/lib/cosec/edit";
import type { CosecCompany, CosecDocument } from "@/lib/cosec/types";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { ActionButton, Empty, Field, FormModal, RowMenu, Select, str, useFile } from "../../ui/kit";
import { day } from "../../ui/format";

/** Documents (0368): by folder, searchable, each one editable by the team. */

const FOLDERS = ["Bizfile", "AGM", "Financial statements", "Tax", "Resolutions", "Registers", "ESOP", "Engagement", "Other"];

function DocForm({ d, title, submit, onClose, change }: { d?: CosecDocument; title: string; submit: string; onClose: () => void; change: (x: CosecDocument) => (c: CosecCompany) => CosecCompany }) {
  const { today, company } = useFile();
  const folders = Array.from(new Set([...FOLDERS, ...(company.data.documents ?? []).map((x) => x.folder)]));
  return (
    <FormModal title={title} submit={submit} onClose={onClose} change={(f) => change({ title: str(f, "title"), folder: str(f, "folder"), date: str(f, "date") || undefined, href: str(f, "href") || undefined, signed: str(f, "signed") === "yes" || undefined })}>
      <Field label="Name" name="title" value={d?.title} placeholder="e.g. AGM 2027 – resolutions" required full />
      <Field label="Folder" name="folder" value={d?.folder} list="cs-folders" placeholder="Choose or type" />
      <datalist id="cs-folders">
        {folders.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <Field label="Date" name="date" type="date" value={d?.date ?? (d ? "" : today)} />
      <Select
        label="Signed?"
        name="signed"
        value={d?.signed ? "yes" : ""}
        options={[
          ["", "No / not needed"],
          ["yes", "Signed"],
        ]}
      />
      <Field label="Link (Drive or FD Sign, optional)" name="href" value={d?.href} placeholder="https://…" full hint="Clients can open the link from their dashboard, so share it with them first." />
    </FormModal>
  );
}

export default function Documents() {
  const { company: c, team } = useFile();
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  const docs = (c.data.documents ?? []).map((d, i) => ({ d, i }));
  const folders = Array.from(new Set(docs.map(({ d }) => d.folder)));
  const needle = q.trim().toLowerCase();
  const shown = docs.filter(({ d }) => (!folder || d.folder === folder) && (!needle || `${d.title} ${d.folder}`.toLowerCase().includes(needle))).sort((a, b) => (b.d.date ?? "").localeCompare(a.d.date ?? ""));
  const shownFolders = folders.filter((f) => shown.some(({ d }) => d.folder === f));

  return (
    <>
      <PageHead title="Documents" desc={`${docs.length} document${docs.length === 1 ? "" : "s"} in ${folders.length} folder${folders.length === 1 ? "" : "s"}.`}>
        <ActionButton label="Add document" render={(close) => <DocForm title="Add a document" submit="Add" onClose={close} change={(d) => (x) => addDocument(x, d)} />} />
      </PageHead>

      {docs.length > 0 && (
        <div className="cs-toolbar">
          <label className="cs-search">
            <Icon name="search" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search documents" aria-label="Search documents" />
          </label>
          <div className="cs-chips">
            <button type="button" className={!folder ? "on" : undefined} onClick={() => setFolder(null)}>
              All
            </button>
            {folders.map((f) => (
              <button key={f} type="button" className={folder === f ? "on" : undefined} onClick={() => setFolder(folder === f ? null : f)}>
                {f}
              </button>
            ))}
          </div>
        </div>
      )}

      {shownFolders.map((f) => (
        <section className="cs-box flush" key={f}>
          <div className="cs-box-h">
            <h3>
              <Icon name="folder" /> {f}
            </h3>
            <span className="cs-note">{shown.filter(({ d }) => d.folder === f).length}</span>
          </div>
          <ul className="cs-docs">
            {shown
              .filter(({ d }) => d.folder === f)
              .map(({ d, i }) => (
                <li key={`${d.title}-${i}`} className={team ? "click" : undefined} onClick={team ? () => setEdit(i) : undefined}>
                  <span className="cs-doc-ic">
                    <Icon name="file" />
                  </span>
                  <span className="cs-doc-t">
                    {d.href ? (
                      <a href={d.href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                        {d.title} <Icon name="link" size={13} />
                      </a>
                    ) : (
                      d.title
                    )}
                  </span>
                  {d.signed && <span className="cs-pill ok">Signed</span>}
                  <span className="cs-doc-d">{day(d.date)}</span>
                  <RowMenu
                    items={[
                      { label: "Edit", icon: "edit", render: (close) => <DocForm d={d} title="Edit document" submit="Save" onClose={close} change={(nd) => (x) => updateDocument(x, i, nd)} /> },
                      { label: "Remove", icon: "trash", danger: true, render: (close) => <FormModal title={`Remove “${d.title}”?`} intro="It comes off the dashboard. The file itself (in Drive or FD Sign) is not touched." submit="Remove" danger onClose={close} change={() => (x) => removeDocument(x, i)} /> },
                    ]}
                  />
                </li>
              ))}
          </ul>
        </section>
      ))}
      {!docs.length && (
        <section className="cs-box">
          <Empty icon="folder" title="No documents yet">
            Add the Bizfile, AGM papers, financial statements and tax documents as they are done.
          </Empty>
        </section>
      )}
      {docs.length > 0 && !shown.length && (
        <section className="cs-box">
          <Empty icon="search" title="No documents match" />
        </section>
      )}

      {edit !== null && c.data.documents?.[edit] && <DocForm d={c.data.documents[edit]} title="Edit document" submit="Save" onClose={() => setEdit(null)} change={(nd) => (x) => updateDocument(x, edit, nd)} />}
    </>
  );
}
