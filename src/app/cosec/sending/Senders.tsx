"use client";

import { useCallback, useEffect, useState } from "react";
import type { SenderProfile } from "@/lib/cosec/sender";
import Icon from "../ui/Icon";

type Load = { senders: SenderProfile[]; setUp: boolean; microsoft: boolean; me: string };
type Form = Record<"id" | "brand" | "tag" | "badge" | "signOff" | "website" | "logoUrl" | "buttonUrl" | "fromAddress" | "replyTo" | "cc" | "previewTo" | "approvers", string>;

const toForm = (s?: SenderProfile): Form => ({
  id: s?.id ?? "",
  brand: s?.brand ?? "",
  tag: s?.tag ?? "",
  badge: s?.badge ?? "",
  signOff: s?.signOff ?? "",
  website: s?.website ?? "",
  logoUrl: s?.logoUrl ?? "",
  buttonUrl: s?.buttonUrl ?? "",
  fromAddress: s?.fromAddress ?? "",
  replyTo: s?.replyTo ?? "",
  cc: (s?.cc ?? []).join(", "),
  previewTo: (s?.previewTo ?? []).join(", "),
  approvers: (s?.approvers ?? []).join(", "),
});

const FIELDS: { k: keyof Form; label: string; hint?: string; full?: boolean; req?: boolean }[] = [
  { k: "brand", label: "Firm's name", hint: "At the top of the email when there is no logo, and the draft's From name", req: true },
  { k: "tag", label: "Subject tag", hint: "“FD” makes the subject “FD x Kestrel Cosec: …”", req: true },
  { k: "badge", label: "Badge", hint: "The small black label above the title (default: tag + COSEC)" },
  { k: "signOff", label: "Signed", hint: "Under “Kind regards,” (default: the firm's name)" },
  { k: "fromAddress", label: "Sends from (mailbox)", hint: "The mailbox connected below must be this one", req: true },
  { k: "replyTo", label: "Replies go to", hint: "Optional" },
  { k: "cc", label: "Copied (Cc)", hint: "Up to 6, separated by commas" },
  { k: "previewTo", label: "Approval preview goes to", hint: "Before anything reaches the client (up to 6)", req: true },
  { k: "approvers", label: "Who may approve and send", hint: "Their login email (up to 10). With no one here, nothing can be sent from the dashboard", full: true },
  { k: "website", label: "Website", hint: "https://… (optional)" },
  { k: "logoUrl", label: "Logo picture", hint: "https://… (optional)" },
  { k: "buttonUrl", label: "Website button picture", hint: "https://… (optional; otherwise a plain button)", full: true },
];

export default function Senders({ connected, error }: { connected?: boolean; error?: string }) {
  const [data, setData] = useState<Load | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(toForm());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(error ?? null);
  const [note, setNote] = useState<string | null>(connected ? "The mailbox is connected." : null);

  const load = useCallback(async () => {
    const res = await fetch("/api/cosec/senders", { cache: "no-store" });
    const j = (await res.json().catch(() => null)) as (Load & { error?: string }) | null;
    if (!res.ok || !j) return setErr(j?.error ?? "Could not load the profiles.");
    setData(j);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server once
    void load();
  }, [load]);

  const edit = (s?: SenderProfile) => {
    setErr(null);
    setNote(null);
    setForm(toForm(s));
    setOpen(s?.id ?? "+new");
  };

  async function post(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setErr(null);
    setNote(null);
    const res = await fetch("/api/cosec/senders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res.ok) return setErr(j?.error ?? "That did not work."), false;
    setNote(done);
    await load();
    return true;
  }

  if (!data) return <section className="cs-box">{err ? <p className="cs-err" role="alert">{err}</p> : <p className="cs-note">Loading…</p>}</section>;

  return (
    <>
      {!data.setUp && (
        <p className="cs-banner">
          <Icon name="info" size={15} />
          <span>Profiles can be saved once supabase/193_cosec_senders.sql has been run. Until then the emails use the details below, as drafts.</span>
        </p>
      )}
      {!data.microsoft && (
        <p className="cs-banner">
          <Icon name="info" size={15} />
          <span>Sending from the dashboard is not switched on yet on the server (the Microsoft app and COSEC_TOKEN_KEY). Until then, the team downloads each email as a draft.</span>
        </p>
      )}
      {note && (
        <p className="cs-banner ok" role="status">
          <Icon name="check" size={15} />
          <span>{note}</span>
        </p>
      )}
      {err && (
        <p className="cs-err" role="alert">
          <Icon name="alert" size={14} /> {err}
        </p>
      )}

      {data.senders.map((s, i) => {
        const approver = s.approvers.includes(data.me);
        const locked = s.approvers.length > 0 && !approver;
        return (
          <section className="cs-box snd" key={s.id}>
            <div className="cs-box-h">
              <h3>
                {s.brand} {i === 0 && <span className="cs-pill mute">used unless a client names another</span>}
              </h3>
              {open !== s.id && !locked && (
                <button type="button" className="cs-btn sm" onClick={() => edit(s)}>
                  <Icon name="edit" size={13} /> Change
                </button>
              )}
            </div>
            <dl className="snd-dl">
              <dt>Subject</dt>
              <dd>{s.tag} x [client] Cosec: …</dd>
              <dt>Sends from</dt>
              <dd>
                {s.fromAddress}{" "}
                {s.mail ? (
                  <span className={`cs-pill ${s.mail.error ? "bad" : "ok"}`}>{s.mail.error ? "needs connecting again" : "connected"}</span>
                ) : (
                  <span className="cs-pill warn">not connected</span>
                )}
              </dd>
              <dt>Copied</dt>
              <dd>{s.cc.join(", ") || "No one"}</dd>
              <dt>Replies go to</dt>
              <dd>{s.replyTo || s.fromAddress}</dd>
              <dt>Preview goes to</dt>
              <dd>{s.previewTo.join(", ")}</dd>
              <dt>Approves</dt>
              <dd>{s.approvers.join(", ") || <span className="cs-warn">No one yet: nothing can be sent from the dashboard</span>}</dd>
            </dl>
            {s.mail?.error && <p className="cs-err">{s.mail.error}</p>}
            {locked && <p className="cs-note">Only the people who approve this profile&rsquo;s emails can change it or its mailbox.</p>}
            {data.setUp && !locked && open !== s.id && (
              <div className="cs-actions">
                {s.mail ? (
                  <button type="button" className="cs-btn sm" disabled={busy} onClick={() => post({ action: "disconnect", id: s.id }, "The mailbox is disconnected.")}>
                    Disconnect the mailbox
                  </button>
                ) : (
                  <a className={`cs-btn sm gold${data.microsoft ? "" : " off"}`} href={data.microsoft ? `/api/cosec/senders/connect?sender=${encodeURIComponent(s.id)}` : undefined} aria-disabled={!data.microsoft}>
                    <Icon name="link" size={13} /> Connect {s.fromAddress}
                  </a>
                )}
                <span className="cs-note small">The person who holds {s.fromAddress} signs in to Microsoft themselves. The password is never seen or kept here.</span>
              </div>
            )}
            {open === s.id && <Editor form={form} setForm={setForm} busy={busy} isNew={false} onCancel={() => setOpen(null)} onSave={async () => (await post({ action: "save", sender: form }, "Saved.")) && setOpen(null)} />}
          </section>
        );
      })}

      {data.setUp &&
        (open === "+new" ? (
          <section className="cs-box snd">
            <div className="cs-box-h">
              <h3>New sender profile</h3>
            </div>
            <p className="cs-note">For a firm whose clients&rsquo; emails go out under its own name and mailbox. A client is moved to it in step 2 of &ldquo;How will the AGM be held?&rdquo;.</p>
            <Editor form={form} setForm={setForm} busy={busy} isNew onCancel={() => setOpen(null)} onSave={async () => (await post({ action: "save", sender: form }, "Saved.")) && setOpen(null)} />
          </section>
        ) : (
          <button type="button" className="cs-btn" onClick={() => edit()}>
            <Icon name="plus" size={14} /> Add a sender profile
          </button>
        ))}
    </>
  );
}

function Editor({ form, setForm, busy, isNew, onSave, onCancel }: { form: Form; setForm: (f: Form) => void; busy: boolean; isNew: boolean; onSave: () => void; onCancel: () => void }) {
  return (
    <form
      className="cs-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      {isNew && (
        <label>
          <span>
            Short name <i>*</i>
          </span>
          <input value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value.toLowerCase() })} placeholder="harbour" />
          <small>Letters, numbers and dashes. It cannot be changed later.</small>
        </label>
      )}
      {FIELDS.map((f) => (
        <label key={f.k} className={f.full ? "full" : undefined}>
          <span>
            {f.label} {f.req && <i>*</i>}
          </span>
          <input value={form[f.k]} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} />
          {f.hint && <small>{f.hint}</small>}
        </label>
      ))}
      <div className="cs-actions">
        <button type="submit" className="cs-btn gold" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="cs-btn" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
