"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addDocuments, removeEmailDocuments } from "@/lib/cosec/edit";
import { byThread, documentsFrom, isDocumentFile, type CosecEmail, type EmailAttachment, type Party } from "@/lib/cosec/emails";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { Empty, useFile } from "../../ui/kit";
import { day } from "../../ui/format";
import { fileHref, uploader, type Storage, sha256Hex } from "../../ui/upload";

/**
 * Emails (0374; Rachel, 11 Dec 2026): every email with the client, grouped
 * by subject, with the full text and the files that came with it.
 *
 * The team adds emails by choosing the .eml files saved from Outlook. Each is
 * read in the browser; its text goes to the dashboard and its attachments go
 * straight to private storage and onto the Documents page. An email from a
 * blocked party is refused; one that only Founders Doc and the client are on
 * is marked "Shown to client"; anything else stays with the team.
 *
 * Only the documents of emails shown to the client are written on the
 * client's file (which the client's own login can read). The documents of
 * team-only emails are worked out from the emails for the team's pages.
 */

type Tally = { added: number; docs: number; duplicate: number; refused: number; team: number; failed: string[] };
const who = (p: Party) => p.name || p.email;
const htmlToText = (html: string) =>
  html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export default function Emails({ emails, storage }: { emails: CosecEmail[]; storage: Storage }) {
  const { company: c, team, preview, save } = useFile();
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "client" | "team">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tally, setTally] = useState<Tally | null>(null);
  const [error, setError] = useState<string | null>(null);
  /* 0377: the email being asked about ("Remove this email?"), and the one being removed. */
  const [asking, setAsking] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  /* 0378: what "Check again" found. */
  const [checked, setChecked] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => emails.filter((e) => (filter === "all" || e.visibility === filter) && (!needle || `${e.subject} ${who(e.from)} ${e.from.email} ${e.body}`.toLowerCase().includes(needle))), [emails, filter, needle]);
  const threads = useMemo(() => byThread(shown), [shown]);
  const count = { all: emails.length, client: emails.filter((e) => e.visibility === "client").length, team: emails.filter((e) => e.visibility === "team").length };

  async function importFiles(files: FileList) {
    setError(null);
    setTally(null);
    const t: Tally = { added: 0, docs: 0, duplicate: 0, refused: 0, team: 0, failed: [] };
    const newDocs: ReturnType<typeof documentsFrom> = [];
    const { default: PostalMime } = await import("postal-mime");
    const put = uploader(storage);
    const list = Array.from(files);
    for (let n = 0; n < list.length; n++) {
      const file = list[n];
      setBusy(`Reading ${n + 1} of ${list.length}: ${file.name}`);
      try {
        if (!/\.eml$/i.test(file.name)) throw new Error("not an .eml file");
        const m = await PostalMime.parse(await file.arrayBuffer());
        const party = (a?: { name?: string; address?: string } | null): Party | null => (a?.address ? { name: a.name || undefined, email: a.address } : null);
        const many = (l?: { name?: string; address?: string; group?: { name?: string; address?: string }[] }[]) => (l ?? []).flatMap((a) => (a.group ? a.group : [a])).map(party).filter((p): p is Party => !!p);
        const files2 = (m.attachments ?? [])
          .map((a) => ({ name: a.filename || "attachment", type: a.mimeType || "application/octet-stream", bytes: typeof a.content === "string" ? new TextEncoder().encode(a.content) : new Uint8Array(a.content as ArrayBuffer), inline: a.disposition === "inline" || !!a.related }))
          .map((a) => ({ ...a, size: a.bytes.byteLength }))
          .filter(isDocumentFile);
        const res = await fetch("/api/cosec/emails", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            slug: c.slug,
            email: { messageId: m.messageId, sentAt: m.date ?? new Date(file.lastModified).toISOString(), subject: m.subject ?? "", from: party(m.from), to: many(m.to), cc: many(m.cc), body: (m.text?.trim() ? m.text : htmlToText(m.html ?? "")).slice(0, 200_000), attachments: files2.map((a) => ({ name: a.name, size: a.size, type: a.type })) },
          }),
        });
        const j = (await res.json().catch(() => null)) as { email?: CosecEmail; refused?: boolean; duplicate?: boolean; error?: string } | null;
        if (j?.refused) {
          t.refused += 1;
          continue;
        }
        if (j?.duplicate) {
          t.duplicate += 1;
          continue;
        }
        if (!res.ok || !j?.email) throw new Error(j?.error ?? "could not be saved");
        const saved: EmailAttachment[] = [];
        const prints = new Map<string, string>();
        for (let k = 0; k < j.email.attachments.length; k++) {
          const a = j.email.attachments[k];
          const src = files2[k];
          if (!a.path || !src) continue;
          setBusy(`Saving ${n + 1} of ${list.length}: ${a.name}`);
          /* 0426: stored exactly as it came with the email; its fingerprint is kept with the document */
          const sha = await sha256Hex(src.bytes as Uint8Array);
          if (!(await put(a.path, new Blob([src.bytes as BlobPart], { type: src.type }), src.type))) throw new Error(`“${a.name}” could not be stored`);
          if (sha) prints.set(a.path, sha);
          saved.push(a);
        }
        newDocs.push(...documentsFrom(j.email, saved, c.name).map((d) => (d.path && prints.has(d.path) ? { ...d, sha256: prints.get(d.path) } : d)));
        t.added += 1;
        t.docs += saved.length;
        if (j.email.visibility === "team") t.team += 1;
      } catch (e) {
        t.failed.push(`${file.name}: ${e instanceof Error ? e.message : "could not be read"}`);
      }
    }
    /* Only what the client may see goes on the client's file. */
    const forClient = newDocs.filter((d) => !d.teamOnly);
    if (forClient.length) {
      setBusy("Adding the documents…");
      const msg = await save((x) => addDocuments(x, forClient, `${forClient.length} document${forClient.length === 1 ? "" : "s"} added from the client's emails`), "Emails added");
      if (msg) setError(`The emails were saved, but their documents were not added to the Documents page: ${msg}`);
    }
    setBusy(null);
    setTally(t);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  async function setVisibility(e: CosecEmail, visibility: "client" | "team") {
    setError(null);
    const res = await fetch("/api/cosec/emails", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: c.slug, id: e.id, visibility }) });
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) return setError(j?.error ?? "Could not save.");
    /* The documents that came with it follow the email: on the client's file only while the email is shown to the client. */
    const docs = documentsFrom({ ...e, visibility }, e.attachments.filter((a) => a.path), c.name);
    const has = (c.data.documents ?? []).some((d) => d.emailId === e.id);
    if (visibility === "client" ? docs.length : has) {
      const msg = await save((x) => (visibility === "client" ? addDocuments(x, docs, `${docs.length} document${docs.length === 1 ? "" : "s"} shown to the client`) : removeEmailDocuments(x, e.id)), visibility === "client" ? "Shown to the client" : "Team only");
      if (msg) setError(msg);
    }
    router.refresh();
  }

  /* 0378: sort the emails already here again, after the client's addresses (or the blocked list) changed. */
  async function checkAgain() {
    setError(null);
    setTally(null);
    setChecked(null);
    setBusy("Checking every email again…");
    const res = await fetch("/api/cosec/emails", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: c.slug, recheck: true }) });
    const j = (await res.json().catch(() => null)) as { error?: string; checked?: number; failed?: number; changed?: { id: string; visibility: "client" | "team" | "removed" }[] } | null;
    if (!res.ok || !j?.changed) {
      setBusy(null);
      return setError(j?.error ?? "Could not check the emails.");
    }
    /* The documents follow their emails: on the client's file only while the email is shown to the client. */
    const toClient = j.changed.filter((x) => x.visibility === "client").map((x) => emails.find((e) => e.id === x.id)).filter((e): e is CosecEmail => !!e);
    const off = j.changed.filter((x) => x.visibility !== "client").map((x) => x.id);
    const docs = toClient.flatMap((e) => documentsFrom({ ...e, visibility: "client" }, e.attachments.filter((a) => a.path), c.name));
    const has = (c.data.documents ?? []).some((d) => d.emailId && off.includes(d.emailId));
    if (docs.length || has) {
      const msg = await save((x) => addDocuments(off.reduce((y, id) => removeEmailDocuments(y, id), x), docs, `${docs.length} document${docs.length === 1 ? "" : "s"} shown to the client`), "Checked");
      if (msg) setError(`The emails were sorted, but the Documents page was not updated: ${msg}`);
    }
    const n = (v: string) => j.changed!.filter((x) => x.visibility === v).length;
    const parts = [n("client") && `${n("client")} now shown to the client`, n("team") && `${n("team")} updated as team only`, n("removed") && `${n("removed")} removed (blocked sender)`, j.failed && `${j.failed} could not be changed`].filter(Boolean);
    setChecked(`Checked ${j.checked ?? emails.length} email${(j.checked ?? emails.length) === 1 ? "" : "s"}: ${parts.length ? parts.join(", ") : "nothing needed changing"}.`);
    setBusy(null);
    setOpen(null);
    router.refresh();
  }

  /* 0377: take an email off the dashboard (added to the wrong client, or a test). Its files go with it; the mailbox is not touched. */
  async function remove(e: CosecEmail) {
    setError(null);
    setRemoving(e.id);
    const res = await fetch("/api/cosec/emails", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: c.slug, id: e.id }) });
    const j = (await res.json().catch(() => null)) as { error?: string; filesLeft?: number } | null;
    if (!res.ok) {
      setRemoving(null);
      return setError(j?.error ?? "Could not remove that email.");
    }
    /* Its documents come off the client's file too. */
    if ((c.data.documents ?? []).some((d) => d.emailId === e.id)) {
      const msg = await save((x) => removeEmailDocuments(x, e.id), "Email removed");
      if (msg) setError(`The email was removed, but its documents are still listed. Remove them on the Documents page. (${msg})`);
    }
    if (j?.filesLeft) setError("The email was removed. Its files could not be cleared from storage; they are no longer shown anywhere.");
    setAsking(null);
    setRemoving(null);
    setOpen(null);
    setTally(null);
    router.refresh();
  }

  return (
    <>
      <PageHead title="Emails" desc={team ? "Every email with this client, grouped by subject. Only emails between Founders Doc and the client are shown to the client." : "Your emails with Founders Doc, grouped by subject."}>
        {team && emails.length > 0 && (
          <button type="button" className="cs-btn" disabled={!!busy} title="Sort the emails again after changing the client's email addresses" onClick={() => void checkAgain()}>
            <Icon name="undo" /> Check again
          </button>
        )}
        {team && (
          <label className={`cs-btn gold cs-upload${busy ? " off" : ""}`}>
            <Icon name="plus" /> {busy ? "Working…" : "Add emails (.eml)"}
            <input ref={input} type="file" accept=".eml,message/rfc822" multiple hidden disabled={!!busy} onChange={(e) => e.target.files?.length && void importFiles(e.target.files)} />
          </label>
        )}
      </PageHead>

      {team && !(c.data.clientEmails ?? []).length && (
        <p className="cs-banner warn">
          <Icon name="info" /> The client&apos;s email addresses are not set yet, so every email stays with the team. Add them under More → Settings → Client emails.
        </p>
      )}
      {busy && (
        <p className="cs-banner" role="status">
          <Icon name="clock" /> {busy}
        </p>
      )}
      {tally && (
        <div className="cs-banner ok" role="status">
          <Icon name="check" />
          <span>
            <b>
              {tally.added} email{tally.added === 1 ? "" : "s"} added
            </b>
            , {tally.docs} document{tally.docs === 1 ? "" : "s"}.{tally.team ? ` ${tally.team} kept for the team only.` : ""}
            {tally.duplicate ? ` ${tally.duplicate} already there.` : ""}
            {tally.refused ? ` ${tally.refused} refused (blocked sender).` : ""}
            {tally.failed.length ? ` ${tally.failed.length} could not be read: ${tally.failed.slice(0, 3).join("; ")}.` : ""}
          </span>
        </div>
      )}
      {checked && (
        <p className="cs-banner ok" role="status">
          <Icon name="check" /> {checked}
        </p>
      )}
      {error && (
        <p className="cs-err" role="alert">
          <Icon name="alert" /> {error}
        </p>
      )}

      {emails.length > 0 && (
        <div className="cs-toolbar">
          <label className="cs-search">
            <Icon name="search" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search emails" aria-label="Search emails" />
          </label>
          {team && (
            <div className="cs-chips">
              {(
                [
                  ["all", `All (${count.all})`],
                  ["client", `Shown to client (${count.client})`],
                  ["team", `Team only (${count.team})`],
                ] as const
              ).map(([k, l]) => (
                <button key={k} type="button" className={filter === k ? "on" : undefined} onClick={() => setFilter(k)}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {threads.map((t) => (
        <section className="cs-box flush" key={t.subject}>
          <div className="cs-box-h">
            <h3>
              <Icon name="mail" /> {t.subject}
            </h3>
            <span className="cs-note">
              {t.emails.length} email{t.emails.length === 1 ? "" : "s"}
            </span>
          </div>
          <ul className="cs-mails">
            {t.emails.map((e) => {
              const on = open === e.id;
              return (
                <li key={e.id} className={on ? "on" : undefined}>
                  <button type="button" className="cs-mail-h" aria-expanded={on} onClick={() => setOpen(on ? null : e.id)}>
                    <span className="d">{day(e.sentAt.slice(0, 10))}</span>
                    <span className="f">
                      <b>{who(e.from)}</b>
                      <small>to {e.to.map(who).slice(0, 3).join(", ") || "—"}{e.to.length > 3 ? ` +${e.to.length - 3}` : ""}</small>
                    </span>
                    {e.attachments.length > 0 && (
                      <span className="cs-pill mute">
                        <Icon name="file" size={12} /> {e.attachments.length}
                      </span>
                    )}
                    {team && <span className={`cs-pill ${e.visibility === "client" ? "ok" : e.locked ? "bad" : "mute"}`}>{e.visibility === "client" ? "Shown to client" : e.locked ? "Team only · locked" : "Team only"}</span>}
                    <Icon name="chevD" size={14} />
                  </button>
                  {on && (
                    <div className="cs-mail-b">
                      <p className="cs-mail-meta">
                        From {e.from.name ? `${e.from.name} <${e.from.email}>` : e.from.email}
                        <br />
                        To {e.to.map((p) => p.email).join(", ") || "—"}
                        {e.cc.length > 0 && (
                          <>
                            <br />
                            Cc {e.cc.map((p) => p.email).join(", ")}
                          </>
                        )}
                      </p>
                      {team && e.reason && (
                        <p className={`cs-banner ${e.locked ? "bad" : e.visibility === "client" ? "" : "warn"}`}>
                          <Icon name={e.locked ? "alert" : "info"} /> {e.reason}
                        </p>
                      )}
                      <pre className="cs-mail-text">{e.body || "(no text)"}</pre>
                      {e.attachments.length > 0 && (
                        <p className="cs-mail-files">
                          {e.attachments.map((a) => (
                            <a key={a.path ?? a.name} className="cs-btn sm" href={a.path ? fileHref(a.path) : undefined} target="_blank" rel="noreferrer">
                              <Icon name="file" /> {a.name.replace(/^\d+-/, "")}
                            </a>
                          ))}
                        </p>
                      )}
                      {team && (
                        <div className="cs-actions">
                          {!e.locked &&
                            (e.visibility === "team" ? (
                              <button type="button" className="cs-btn sm" onClick={() => void setVisibility(e, "client")}>
                                <Icon name="check" /> Show to the client
                              </button>
                            ) : (
                              <button type="button" className="cs-btn sm" onClick={() => void setVisibility(e, "team")}>
                                <Icon name="x" /> Keep for the team only
                              </button>
                            ))}
                          {asking === e.id ? (
                            <span className="cs-ask-rm" role="alertdialog" aria-label="Remove this email?">
                              <span>
                                Remove this email{e.attachments.length ? ` and its ${e.attachments.length} file${e.attachments.length === 1 ? "" : "s"}` : ""} from the dashboard? This cannot be undone here; your mailbox is not touched.
                              </span>
                              <button type="button" className="cs-btn sm danger" disabled={removing === e.id} onClick={() => void remove(e)}>
                                {removing === e.id ? "Removing…" : "Yes, remove"}
                              </button>
                              <button type="button" className="cs-btn sm" disabled={removing === e.id} onClick={() => setAsking(null)}>
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button type="button" className="cs-btn sm danger-line" onClick={() => setAsking(e.id)}>
                              <Icon name="trash" /> Remove
                            </button>
                          )}
                          {preview && <span className="cs-note">Preview: kept on this computer only.</span>}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {!emails.length && (
        <section className="cs-box">
          <Empty icon="mail" title="No emails yet">
            {team ? "In Outlook, select the client's emails and save them as .eml files, then choose them with “Add emails”." : "Emails between you and Founders Doc will show here."}
          </Empty>
        </section>
      )}
      {emails.length > 0 && !threads.length && (
        <section className="cs-box">
          <Empty icon="search" title="No emails match" />
        </section>
      )}
    </>
  );
}
