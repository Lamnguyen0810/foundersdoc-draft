"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import PdfPages from "../sign/PdfPages";
import type { DocEvent, DocRow } from "@/lib/sign/mine";
import { Av, BuyEnvelopes, day, dayTime, Head, Ic, Pill, Side, signNow, time, useList, when, type View } from "./ui";

/* One request: where it is (each person's progress), what happened (activity),
   and what I can do (remind, download, move to a folder, cancel). */

interface Detail {
  doc: DocRow & { message: string | null; sha256: string };
  copies: Array<{ email: string; sentAt: string | null }>;
  events: DocEvent[];
  folders: Array<{ id: string; name: string; colour: string }>;
  /** 0321: the Slack channel this request posts its progress to */
  slackChannel: string | null;
}

export default function DetailPage({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const list = useList();
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState("");
  const [preview, setPreview] = useState("");
  const [now] = useState(() => Date.now());
  const [slackCh, setSlackCh] = useState<string | null>(null);
  /* 0403: no envelopes left when sending this draft: ask them to buy (Stripe brings them back here) */
  const [payFor, setPayFor] = useState(false);
  const paidRun = useRef(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/fd-sign/${id}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || "Could not load this request.");
    setD(j as Detail);
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
    const sent = params.get("sent");
    if (sent) {
      setToast(`Sent. ${sent} has been emailed.`);
      try {
        setPreview(sessionStorage.getItem("fds-preview-link") ?? "");
        sessionStorage.removeItem("fds-preview-link");
      } catch {
        /* preview only */
      }
      router.replace(`/fd-sign/d/${id}`, { scroll: false });
    }
  }, [load, params, router, id]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  /* 0321: post this request's progress to a Slack channel (or stop) */
  async function saveSlack(channel: string) {
    setBusy("slack");
    setErr("");
    const r = await fetch(`/api/fd-sign/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "slack", channel }) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setErr(j.error || "Could not save that.");
    setSlackCh(null);
    setToast(j.channel ? "Slack updates on: opens, codes and signatures will be posted there." : "Slack updates off.");
    void load();
  }

  async function act(action: "remind" | "cancel" | "move" | "send" | "discard", folderId?: string | null) {
    if (action === "cancel" && !confirm("Cancel this request? Nobody will be able to sign it any more.")) return;
    setBusy(action);
    setErr("");
    const r = await fetch(`/api/fd-sign/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, folderId }) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (action === "send" && r.status === 429 && j.buy) return setPayFor(true);
    if (!r.ok) return setErr(j.error || "Could not do that.");
    setToast(action === "remind" ? `Reminder sent to ${j.to}.` : action === "cancel" ? "Request cancelled." : action === "send" ? `Sent for signing to ${j.to}.` : action === "discard" ? "Draft discarded." : "Moved.");
    void load();
    void list.reload();
  }

  /* 0403: back from Stripe. paid=1: send the draft now, as they asked (the envelopes can take a few
     seconds to arrive from Stripe, so try again a few times). notpaid=1: nothing was charged. */
  useEffect(() => {
    if (!d || paidRun.current) return;
    const paid = params.get("paid") === "1";
    const notPaid = params.get("notpaid") === "1";
    if (!paid && !notPaid) return;
    paidRun.current = true;
    router.replace(`/fd-sign/d/${id}`, { scroll: false });
    if (notPaid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- once, on coming back from Stripe
      if (d.doc.status === "draft") setToast("No payment was taken. Your draft is saved here: press Send now whenever you're ready.");
      return;
    }
    if (d.doc.status !== "draft") return;
    void (async () => {
      setBusy("send");
      setToast("Payment received, thank you. Sending your document…");
      for (let k = 0; k < 8; k++) {
        const r = await fetch(`/api/fd-sign/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "send" }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) {
          setBusy("");
          setToast(`Payment received, thank you. Sent for signing to ${j.to}.`);
          void load();
          void list.reload();
          return;
        }
        if (r.status !== 429) {
          setBusy("");
          return setErr(j.error || "Payment received, but the document couldn't be sent. Please press Send now.");
        }
        await new Promise((res) => setTimeout(res, 2500));
      }
      setBusy("");
      setToast("");
      setErr("Payment received, thank you. Your envelopes are still on their way: please press Send now in a minute.");
      void list.reload();
    })();
  }, [d, params, router, id, load, list]);

  const doc = d?.doc;
  const folder = doc?.folderId ? d?.folders.find((f) => f.id === doc.folderId) : null;
  const meNow = doc?.status === "waiting_me" ? doc.signers.find((s) => s.me && s.status === "invited") : null;
  const view: View | null = folder ? `folder:${folder.id}` : null;

  return (
    <div className="fds">
      {payFor && <BuyEnvelopes draftId={id} onClose={() => setPayFor(false)} />}
      <Head />
      <div className="fds-shell">
        <Side data={list.data} view={view} onView={(v) => router.push(v === "all" ? "/fd-sign" : `/fd-sign?v=${encodeURIComponent(v)}`)} onFolders={list.reload} />
        <main className="fds-main">
          {err && <div className="fds-err">{err}</div>}
          {preview && (
            <div className="fds-err" style={{ background: "var(--fds-gold-soft)", color: "var(--fds-gold-tx)" }}>
              Preview (no emails): <a href={preview} style={{ textDecoration: "underline" }}>open the signing page</a>
            </div>
          )}
          {!doc ? (
            !err && <p className="fds-muted">Loading…</p>
          ) : (
            <>
              <div className="fds-crumb">
                <Link href="/fd-sign">My documents</Link>
                <Ic n="chev" s={13} />
                {folder && (
                  <>
                    <Link href={`/fd-sign?v=folder:${folder.id}`}>{folder.name}</Link>
                    <Ic n="chev" s={13} />
                  </>
                )}
                <span>{doc.title}</span>
              </div>
              <div className="fds-dh">
                <h1>{doc.title}</h1>
                <Pill d={doc} />
                <span className="fds-sp" />
                {meNow && (
                  <button className="fds-btn sm gold" disabled={!!busy} onClick={() => void signNow(meNow.id).then((e) => e && (e.ok ? setToast(e.text) : setErr(e.text)))}>
                    <Ic n="pen" s={15} />
                    Sign now
                  </button>
                )}
                {/* 0305: a saved draft: send it now, or throw it away */}
                {/* 0311: a new request from this one: everything copied, ready to change */}
                <Link className="fds-btn sm" href={`/fd-sign/new?copy=${doc.id}`} title="A new request with the same document, people, boxes and settings">
                  <Ic n="copy" s={15} />
                  Duplicate
                </Link>
                {doc.status === "draft" && (
                  <Link className="fds-btn sm" href={`/fd-sign/new?edit=${doc.id}`}>
                    <Ic n="pen" s={15} />
                    Edit draft
                  </Link>
                )}
                {doc.status === "draft" && (
                  <button className="fds-btn sm gold" disabled={!!busy} onClick={() => void act("send")}>
                    <Ic n="mail" s={15} />
                    {busy === "send" ? "Sending…" : "Send now"}
                  </button>
                )}
                {(doc.status === "waiting" || doc.status === "waiting_me") && !meNow && (
                  <button className={`fds-btn sm${params.get("remind") === "1" ? " pulse" : ""}`} disabled={!!busy} onClick={() => void act("remind")}>
                    <Ic n="bell" s={15} />
                    {busy === "remind" ? "Sending…" : `Remind ${doc.waitingFor?.split(/\s+/)[0] ?? ""}`}
                  </button>
                )}
                <a className="fds-btn sm" href={`/api/sign/file?e=${doc.id}${doc.status === "completed" ? "&signed=1" : ""}&download=1`}>
                  <Ic n="dl" s={15} />
                  {doc.status === "completed" ? "Signed PDF" : "Original PDF"}
                </a>
                <select className="fds-sel" aria-label="Folder" value={doc.folderId ?? ""} disabled={!!busy} onChange={(e) => void act("move", e.target.value || null)}>
                  <option value="">No folder</option>
                  {d.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                {(doc.status === "waiting" || doc.status === "waiting_me" || doc.status === "expired") && (
                  <button className="fds-btn sm ghost danger" disabled={!!busy} onClick={() => void act("cancel")}>
                    Cancel request
                  </button>
                )}
                {doc.status === "draft" && (
                  <button className="fds-btn sm ghost danger" disabled={!!busy} onClick={() => void act("discard")}>
                    Discard draft
                  </button>
                )}
              </div>
              {doc.status === "draft" && (
                <div className="fds-err" style={{ background: "var(--fds-gold-soft)", color: "var(--fds-gold-tx)" }}>
                  Saved as a draft. Nobody has been emailed yet. Check it, then press <b>Send now</b> when you are ready: everything you set up (people, boxes, copies, order and reminders) goes out as it is.
                </div>
              )}

              <div className="fds-dgrid">
                <div className="fds-card fds-pv">
                  <PdfPages src={`/api/sign/file?e=${doc.id}${doc.status === "completed" ? "&signed=1&doc=1" : ""}`} />
                  <div className="fds-meta">
                    <div>
                      Pages <b>{doc.pages ?? "–"}</b>
                    </div>
                    <div>
                      Folder <b>{folder?.name ?? "None"}</b>
                    </div>
                    <div>
                      {doc.status === "draft" ? "Saved" : "Sent"} <b>{dayTime(doc.createdAt)}</b>
                    </div>
                    {doc.completedAt && (
                      <div>
                        Completed <b>{dayTime(doc.completedAt)}</b>
                      </div>
                    )}
                    {doc.expiresAt && (
                      <div>
                        Link expires <b>{day(doc.expiresAt)}</b>
                      </div>
                    )}
                  </div>
                  {doc.status === "completed" && (
                    <a className="fds-btn" style={{ width: "100%", marginTop: 10 }} href={`/api/sign/file?e=${doc.id}&signed=1&download=1`}>
                      <Ic n="shield" s={15} />
                      Signed PDF with audit trail
                    </a>
                  )}
                </div>

                <div className="fds-card fds-trk">
                  <h3>Progress</h3>
                  {/* 0236 (Rachel): the overall picture first, e.g. 4 of 10 signed · 6 remaining · with Daniel now */}
                  {(() => {
                    const open = doc.status === "waiting" || doc.status === "waiting_me";
                    const left = doc.total - doc.signed;
                    const nowS = open ? doc.signers.find((s) => s.status === "invited") : undefined;
                    return (
                      <div className="fds-sum">
                        <span className="fds-bar" aria-hidden="true">
                          <i style={{ width: `${doc.total ? Math.round((doc.signed / doc.total) * 100) : 0}%` }} />
                        </span>
                        <p>
                          <b>
                            {doc.signed} of {doc.total} signed
                          </b>
                          {open && left > 0 && <> · {left} remaining</>}
                        </p>
                        {nowS && (
                          <p className="now">
                            Now with <b>{nowS.me ? "you" : nowS.name}</b> · {nowS.viewedAt ? "opened, not signed yet" : "emailed, not opened yet"}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                  {doc.signers.map((s, i) => {
                    const now = s.status === "invited" && (doc.status === "waiting" || doc.status === "waiting_me");
                    return (
                      <div key={s.id} className={`fds-stepv ${s.status === "signed" ? "done" : now ? "now" : ""}`}>
                        <span className="cir">{s.status === "signed" ? <Ic n="check" s={15} w={2.4} /> : i + 1}</span>
                        <div style={{ minWidth: 0 }}>
                          <b>{s.me ? `${s.name} (you)` : s.name}</b>
                          <small>{s.email}</small>
                          {(s.invitedAt || s.viewedAt || s.signedAt) && (
                            <div className="fds-subs">
                              {s.invitedAt && <span>Emailed {when(s.invitedAt)}</span>}
                              {s.viewedAt && <span>Opened {when(s.viewedAt)}</span>}
                              {s.signedAt && <span>Signed {dayTime(s.signedAt)}</span>}
                            </div>
                          )}
                        </div>
                        <span className="side">
                          {s.status === "signed" ? (
                            <span className="fds-pill completed">Signed</span>
                          ) : now ? (
                            <span className="fds-pill waiting">{s.viewedAt ? "Opened" : "Emailed"}</span>
                          ) : doc.status === "cancelled" ? (
                            "–"
                          ) : (
                            "Waiting"
                          )}
                        </span>
                      </div>
                    );
                  })}
                  {d.copies.map((c) => (
                    <div key={c.email} className="fds-stepv">
                      <span className="cir" style={{ borderStyle: "dashed" }}>
                        <Ic n="mail" s={14} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <b>{c.email}</b>
                        <small>{c.sentAt ? `Copy sent ${when(c.sentAt)}` : "Gets the signed PDF at the end"}</small>
                      </div>
                      <span className="side">Copy</span>
                    </div>
                  ))}
                  {/* 0321 (Rachel): a line in a Slack channel when someone opens it, confirms their code or signs */}
                  {doc.status !== "draft" && (
                    <div className="fds-sha" style={{ wordBreak: "normal" }}>
                      <b>Slack updates:</b>{" "}
                      {slackCh === null ? (
                        <>
                          {d.slackChannel ? <>on, to channel {d.slackChannel}</> : "off"}{" "}
                          <button type="button" className="fds-btn sm ghost" style={{ marginLeft: 6 }} disabled={!!busy} onClick={() => setSlackCh(d.slackChannel ?? "")}>
                            {d.slackChannel ? "Change" : "Turn on"}
                          </button>
                          {d.slackChannel && (
                            <button type="button" className="fds-btn sm ghost danger" disabled={!!busy} onClick={() => void saveSlack("")}>
                              Turn off
                            </button>
                          )}
                        </>
                      ) : (
                        <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                          <input className="fds-inp" style={{ width: 190, padding: "6px 9px" }} aria-label="Slack channel ID" placeholder="Channel ID, e.g. C0123ABCD45" value={slackCh} onChange={(e) => setSlackCh(e.target.value)} autoComplete="off" spellCheck={false} />
                          <button type="button" className="fds-btn sm gold" disabled={!!busy || !slackCh.trim()} onClick={() => void saveSlack(slackCh)}>
                            {busy === "slack" ? "Saving…" : "Save"}
                          </button>
                          <button type="button" className="fds-btn sm ghost" disabled={!!busy} onClick={() => setSlackCh(null)}>
                            Cancel
                          </button>
                          <small style={{ display: "block", width: "100%" }}>A line each time someone opens it, confirms their code, signs or approves. For a private channel, add the Zapier app to it first (/invite @Zapier).</small>
                        </span>
                      )}
                    </div>
                  )}
                  {doc.message && (
                    <div className="fds-sha" style={{ wordBreak: "normal", whiteSpace: "pre-line" }}>
                      <b>Your message:</b> {doc.message}
                    </div>
                  )}
                </div>

                <div className="fds-card fds-tl">
                  <h3>Activity</h3>
                  {d.events.slice(0, 30).map((e, i) => (
                    <div className="fds-ev" key={i}>
                      <time title={dayTime(e.at)}>{now - Date.parse(e.at) < 86_400_000 ? time(e.at) : day(e.at)}</time>
                      <div>
                        <b>
                          {e.who ? `${e.who}: ` : ""}
                          {e.text}
                        </b>
                        {e.ip && <small>IP {e.ip}</small>}
                      </div>
                    </div>
                  ))}
                  <div className="fds-sha">
                    <Ic n="shield" s={14} /> Fingerprint of the original (SHA-256): {doc.sha256.slice(0, 12)}…{doc.sha256.slice(-6)}. The signed PDF ends with an audit trail page listing every step above.
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                <Av name={list.data?.me.name ?? "You"} i={1} s={22} />
                <span className="fds-muted" style={{ fontSize: 12.5, alignSelf: "center" }}>
                  Only you can see this page. People who sign see only the document and their own step.
                </span>
              </div>
            </>
          )}
        </main>
      </div>
      {toast && (
        <div className="fds-toast" role="status">
          <span className="k">
            <Ic n="check" s={13} w={2.4} />
          </span>
          {toast}
        </div>
      )}
    </div>
  );
}
