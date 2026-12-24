"use client";

import { useEffect, useRef, useState } from "react";
import { addDocument, addDocuments, addRequest, removeDocument, updateDocument } from "@/lib/cosec/edit";
import { FOLDER_ORDER, documentFromFile, families, latestBizfile, safeFileName, type DocEntry } from "@/lib/cosec/emails";
import type { CosecCompany, CosecDocument } from "@/lib/cosec/types";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { ActionButton, Empty, Field, FormModal, RowMenu, Select, str, useFile } from "../../ui/kit";
import { day } from "../../ui/format";
import { fileHref, uploader, type Storage, sha256Hex } from "../../ui/upload";
import { BuyButton, useDownloads } from "../../ui/Preview";

/**
 * Documents (0368). 0374 (Rachel, 11 Dec 2026): every version is kept. The
 * same document's drafts, signed copies and earlier Bizfiles sit under the
 * latest one; the Bizfile and the registers come first; and the page says
 * what date the latest Bizfile speaks to, because "latest on file" is not
 * "latest at ACRA".
 *
 * The team also sees the documents of emails kept for the team only (marked
 * "Team only"). Those are not on the client's file: they follow their email,
 * so they are changed from the Emails page, not here.
 */

const FOLDERS = FOLDER_ORDER;

function DocForm({ d, title, submit, onClose, change }: { d?: CosecDocument; title: string; submit: string; onClose: () => void; change: (x: CosecDocument) => (c: CosecCompany) => CosecCompany }) {
  const { today, company } = useFile();
  const folders = Array.from(new Set([...FOLDERS, ...(company.data.documents ?? []).map((x) => x.folder)]));
  return (
    <FormModal
      title={title}
      submit={submit}
      onClose={onClose}
      change={(f) => {
        const status = str(f, "status");
        /* Keep what the form does not show (where the file is, which email it came with). */
        return change({ ...d, title: str(f, "title"), folder: str(f, "folder"), date: str(f, "date") || undefined, href: str(f, "href") || undefined, status: status === "signed" || status === "draft" ? status : undefined, signed: status === "signed" || undefined });
      }}
    >
      <Field label="Name" name="title" value={d?.title} placeholder="e.g. AGM 2027 – resolutions" required full />
      <Field label="Folder" name="folder" value={d?.folder} list="cs-folders" placeholder="Choose or type" />
      <datalist id="cs-folders">
        {folders.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <Field label={d?.folder === "Bizfile" ? "As at (the date on the Bizfile)" : "Date"} name="date" type="date" value={d?.date ?? (d ? "" : today)} />
      <Select
        label="Version"
        name="status"
        value={d?.status ?? (d?.signed ? "signed" : "")}
        options={[
          ["", "Final / not signed"],
          ["draft", "Draft"],
          ["signed", "Signed"],
        ]}
      />
      {!d?.path && <Field label="Link (Drive or FD Sign, optional)" name="href" value={d?.href} placeholder="https://…" full hint="Clients can open the link from their dashboard, so share it with them first." />}
    </FormModal>
  );
}

function Row({ x, latest, earlier, onEdit }: { x: DocEntry; latest: boolean; earlier?: number; onEdit?: (i: number) => void }) {
  const { team, edit } = useFile();
  const { d, i } = x;
  const href = d.path ? fileHref(d.path) : d.href;
  const signed = d.status === "signed" || d.signed;
  /* 0442: a client's own login reads a stored document in the preview, and pays to keep a copy */
  const dl = useDownloads();
  const pay = !team && !edit && dl.mode === "preview-or-pay" && !!d.path;
  /* A team-only document follows its email: it is not on the client's file, so there is nothing to edit here. */
  const mine = edit && !d.teamOnly && !!onEdit;
  return (
    <li className={`${mine ? "click" : ""}${latest ? "" : " old"}`} onClick={mine ? () => onEdit(i) : undefined}>
      <span className="cs-doc-ic">
        <Icon name="file" />
      </span>
      <span className="cs-doc-t">
        {pay ? (
          <a
            href={href}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              dl.open(d.path!, d.title);
            }}
          >
            {d.title} <Icon name="eye" size={13} />
          </a>
        ) : href ? (
          <a href={href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
            {d.title} <Icon name={d.path ? "download" : "link"} size={13} />
          </a>
        ) : (
          d.title
        )}
        {d.received && d.received !== d.date && <span className="cs-sub">Received {day(d.received)}</span>}
      </span>
      {latest && !!earlier && <span className="cs-pill ok">Latest</span>}
      {!latest && <span className="cs-pill mute">Earlier version</span>}
      {signed && <span className="cs-pill ok">Signed</span>}
      {d.status === "draft" && <span className="cs-pill warn">Draft</span>}
      {team && d.teamOnly && (
        <span className="cs-pill mute" title="It came with an email kept for the team only. The client does not see it.">
          Team only
        </span>
      )}
      <span className="cs-doc-d">{d.folder === "Bizfile" && d.date ? `As at ${day(d.date)}` : day(d.date)}</span>
      {pay && <BuyButton path={d.path!} price={dl.price} paid={dl.paid.has(d.path!)} />}
      {mine ? (
        <RowMenu
          items={[
            { label: "Edit", icon: "edit", render: (close) => <DocForm d={d} title="Edit document" submit="Save" onClose={close} change={(nd) => (c) => updateDocument(c, i, nd)} /> },
            { label: "Remove", icon: "trash", danger: true, render: (close) => <FormModal title={`Remove “${d.title}”?`} intro="It comes off the dashboard. The file itself is not deleted." submit="Remove" danger onClose={close} change={() => (c) => removeDocument(c, i)} /> },
          ]}
        />
      ) : (
        <span className="cs-doc-x" />
      )}
    </li>
  );
}

export default function Documents({ teamDocs = [], storage = null }: { teamDocs?: CosecDocument[]; storage?: Storage }) {
  const { company: c, team, edit: canEdit, self, today, save } = useFile();
  const [q, setQ] = useState("");
  /* 0413: a link like documents?q=INV-1213 (from the fact-check page) opens with that search filled in */
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("q");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the link once
    if (want) setQ(want.slice(0, 100));
  }, []);
  const [folder, setFolder] = useState<string | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  /* The client's file first (a document's number is its place on the file), then the team-only ones. */
  const stored = c.data.documents ?? [];
  const all = [...stored, ...(team ? teamDocs : [])];
  const visible = all.map((d, i) => ({ d, i })).filter(({ d }) => team || !d.teamOnly);

  /* Files the team uploads on their own, for a document that did not come with an email. */
  async function upload(files: FileList) {
    setError(null);
    const put = uploader(storage);
    const batch = crypto.randomUUID();
    const docs: CosecDocument[] = [];
    const failed: string[] = [];
    const list = Array.from(files).slice(0, 40);
    for (let n = 0; n < list.length; n++) {
      const f = list[n];
      setBusy(`Saving ${n + 1} of ${list.length}: ${f.name}`);
      const path = `${c.slug}/${batch}/${n + 1}-${safeFileName(f.name)}`;
      if (f.size > 26_214_400) failed.push(`${f.name} (over 25 MB)`);
      else {
        /* 0426: the file goes to storage exactly as it is (no conversion); its fingerprint is kept with it */
        const sha256 = await sha256Hex(f);
        if (await put(path, f, f.type || "application/octet-stream").catch(() => false)) docs.push({ ...documentFromFile(f.name, path, today, c.name), sha256: sha256 ?? undefined });
        else failed.push(f.name);
      }
    }
    if (docs.length) {
      const msg = await save((x) => addDocuments(x, docs), `${docs.length} document${docs.length === 1 ? "" : "s"} added`);
      if (msg) failed.push(msg);
    }
    if (failed.length) setError(`Could not add: ${failed.slice(0, 4).join("; ")}`);
    setBusy(null);
    if (input.current) input.current.value = "";
  }
  const needle = q.trim().toLowerCase();
  const matching = new Set(visible.filter(({ d }) => (!folder || d.folder === folder) && (!needle || `${d.title} ${d.folder}`.toLowerCase().includes(needle))).map(({ i }) => i));
  /* Families are worked out on the whole list, so the index of each document stays its place on the file. */
  const fams = families(all)
    .map((f) => ({ ...f, members: [f.latest, ...f.earlier].filter((m) => matching.has(m.i)) }))
    .filter((f) => f.members.length);
  const folders = Array.from(new Set(visible.map(({ d }) => d.folder))).sort((a, b) => (FOLDERS.indexOf(a) < 0 ? 99 : FOLDERS.indexOf(a)) - (FOLDERS.indexOf(b) < 0 ? 99 : FOLDERS.indexOf(b)));
  const shownFolders = folders.filter((f) => fams.some((x) => x.folder === f));
  const biz = latestBizfile(visible.map(({ d }) => d));

  return (
    <>
      <PageHead title="Documents" desc={`${visible.length} document${visible.length === 1 ? "" : "s"} in ${folders.length} folder${folders.length === 1 ? "" : "s"}. Earlier versions are kept under the latest one.`}>
        {canEdit && (
          <label className={`cs-btn gold cs-upload${busy ? " off" : ""}`}>
            <Icon name="plus" /> {busy ? "Saving…" : "Upload files"}
            <input ref={input} type="file" multiple hidden disabled={!!busy} accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.png,.jpg,.jpeg,.zip,.xml,.xbrl" onChange={(e) => e.target.files?.length && void upload(e.target.files)} />
          </label>
        )}
        <ActionButton label="Add a link" icon="link" variant="plain" render={(close) => <DocForm title="Add a document by link" submit="Add" onClose={close} change={(d) => (x) => addDocument(x, d)} />} />
      </PageHead>

      {busy && (
        <p className="cs-banner" role="status">
          <Icon name="clock" /> {busy}
        </p>
      )}
      {error && (
        <p className="cs-err" role="alert">
          <Icon name="alert" /> {error}
        </p>
      )}

      <div className="cs-banner biz">
        <Icon name="building" />
        <span>
          {biz ? (
            <>
              <b>Latest Bizfile on file: as at {day(biz.date)}.</b> It shows the company as it stood on that date. Anything filed with ACRA after it is not on it.
            </>
          ) : (
            <>
              <b>No Bizfile on file yet.</b> The ACRA Business Profile is the company&apos;s official record.
            </>
          )}
        </span>
        <ActionButton
          label="Request a new Bizfile"
          variant="plain"
          small
          render={(close) => (
            <FormModal title="Request a new Bizfile" intro="Founders Doc buys the latest Business Profile from ACRA and adds it here. A fee applies." submit="Add request" saved="Request added" onClose={close} change={(f) => (x) => addRequest(x, { kind: "Buy a new ACRA Bizfile", title: "Buy the latest ACRA Bizfile", detail: str(f, "detail"), opened: today })}>
              <Field label="Why it is needed (optional)" name="detail" placeholder="e.g. For the bank's account review" full />
            </FormModal>
          )}
        />
      </div>

      {visible.length > 0 && (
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

      {visible.length > 0 && c.data.promos !== false && (
        <p className="cs-note cs-hint">
          <Icon name="pen" size={14} />
          <span>
            Need a document signed?{" "}
            <a href="/e-signature" target="_blank" rel="noreferrer">
              Send it for signing with FD Sign
            </a>
            . Signers need no account.
          </span>
        </p>
      )}

      {shownFolders.map((f) => {
        const inFolder = fams.filter((x) => x.folder === f);
        return (
          <section className="cs-box flush" key={f}>
            <div className="cs-box-h">
              <h3>
                <Icon name="folder" /> {f}
              </h3>
              <span className="cs-note">
                {inFolder.length} document{inFolder.length === 1 ? "" : "s"}
                {inFolder.some((x) => x.members.length > 1) ? ` · ${inFolder.reduce((n, x) => n + x.members.length, 0)} versions` : ""}
              </span>
            </div>
            <ul className="cs-docs">
              {inFolder.map((fam) => {
                const [first, ...rest] = fam.members;
                const isOpen = open[fam.key] || !!needle;
                return (
                  <li key={fam.key} className="fam">
                    <ul>
                      <Row x={first} latest={first.i === fam.latest.i} earlier={fam.earlier.length} onEdit={setEdit} />
                      {isOpen && rest.map((m) => <Row key={m.i} x={m} latest={false} onEdit={setEdit} />)}
                    </ul>
                    {rest.length > 0 && !needle && (
                      <button type="button" className="cs-vers" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [fam.key]: !o[fam.key] }))}>
                        <Icon name="chevD" size={13} /> {isOpen ? "Hide" : "Show"} {rest.length} earlier version{rest.length === 1 ? "" : "s"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {!visible.length && (
        <section className="cs-box">
          <Empty icon="folder" title="No documents yet">
            {team && !self ? "Add the client's emails on the Emails page: every attachment lands here, with its versions. Or upload files here." : canEdit ? "Upload your Bizfile, registers, resolutions and other company documents, or add a link. Earlier versions are kept under the latest one." : "Your company's documents will show here."}
          </Empty>
        </section>
      )}
      {visible.length > 0 && !fams.length && (
        <section className="cs-box">
          <Empty icon="search" title="No documents match" />
        </section>
      )}

      {edit !== null && stored[edit] && <DocForm d={stored[edit]} title="Edit document" submit="Save" onClose={() => setEdit(null)} change={(nd) => (x) => updateDocument(x, edit, nd)} />}
    </>
  );
}
