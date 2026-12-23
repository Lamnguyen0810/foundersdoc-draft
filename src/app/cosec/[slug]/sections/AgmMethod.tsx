"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AGM_WAYS, WAY, answerLine, longDay, planOf, suggestedWays, withPlan } from "@/lib/cosec/agm-method";
import { lastFye } from "@/lib/cosec/generate";
import { addDocuments } from "@/lib/cosec/edit";
import { documentFromFile, safeFileName } from "@/lib/cosec/emails";
import type { AgmReview, AgmWay, CosecDocument } from "@/lib/cosec/types";
import { sha256Hex, uploader, type Storage } from "../../ui/upload";
import { SITE_SENDER, sendReady, senderOf, type OutboxItem, type SenderProfile } from "@/lib/cosec/sender";

type OutboxView = OutboxItem & { html: string; rights: { approve: boolean; cancel: boolean } };
type Outbox = { items: OutboxView[]; senders: SenderProfile[]; setUp: boolean; microsoft: boolean; me: string };
const OUT_STATUS: Record<OutboxItem["status"], { label: string; cls: string }> = {
  pending: { label: "Waiting for approval", cls: "warn" },
  sent: { label: "Sent", cls: "ok" },
  cancelled: { label: "Cancelled", cls: "mute" },
  failed: { label: "Not sent", cls: "bad" },
};
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" }) : "");
import Icon from "../../ui/Icon";
import { useFile } from "../../ui/kit";

/**
 * 0429: "How will the AGM be held?" on the Generate page (the team's only), in Rachel's three steps:
 *   1. AI reviews the constitution (a file on Documents, or pasted text) and the team confirms the options;
 *   2. the email to the client or cosec, with only those options (at most 3), one button each;
 *   3. their answer, which fills the date, time and venue of the AGM papers.
 * 0431: automatic. The constitution is found on Documents (or among the documents of emails kept for the team),
 * picked and reviewed as soon as the page opens; if there is none, it can be uploaded (or dragged) straight here,
 * which puts it on Documents and reviews it. The team still confirms the options before anything is sent.
 * 0433: step 2 can send from the dashboard: "Send for approval", then an approver presses "Approve and send" and
 * it goes from the client's sender profile's mailbox (lib/cosec/sender-server.ts). The draft download stays.
 */

const STATUS: Record<string, { label: string; cls: string }> = {
  allowed: { label: "Allowed", cls: "ok" },
  "not-allowed": { label: "Not allowed", cls: "bad" },
  check: { label: "To decide", cls: "warn" },
};
const LIKELY = /constitution|memorandum|articles|\bm&a\b|\bmaa\b/i;

export default function AgmMethod({ teamDocs = [], storage = null }: { teamDocs?: CosecDocument[]; storage?: Storage }) {
  const { company: c, save, today } = useFile();
  const years = useMemo(() => {
    const last = lastFye(c.fye, today);
    const y = Number(last.slice(0, 4));
    return [0, 1, 2, 3].map((n) => `${y - n}${last.slice(4)}`);
  }, [c.fye, today]);
  const [fye, setFye] = useState(years[0]);
  const plan = planOf(c, fye);
  const docs = useMemo(() => {
    const seen = new Set<string>();
    return [...(c.data.documents ?? []), ...teamDocs]
      .filter((d) => d.path && !seen.has(d.path) && !!seen.add(d.path))
      .sort((a, b) => Number(LIKELY.test(b.title)) - Number(LIKELY.test(a.title)) || (b.date ?? "").localeCompare(a.date ?? ""));
  }, [c.data.documents, teamDocs]);
  const likely = docs.find((d) => LIKELY.test(d.title))?.path ?? "";
  const [picked, setPicked] = useState<string | null>(null);
  const path = picked ?? likely; /* the newest constitution on file, until the team picks another */
  const setPath = (p: string) => setPicked(p);
  const [paste, setPaste] = useState("");
  const [pasting, setPasting] = useState(false);
  const showPaste = pasting || !docs.length;
  const fileIn = useRef<HTMLInputElement>(null);
  const [review, setReview] = useState<AgmReview | null>(null);
  const [ticked, setTicked] = useState<AgmWay[]>([]);
  const [to, setTo] = useState("");
  const [mail, setMail] = useState<{ link: string; subject: string; html: string } | null>(null);
  const [busy, setBusy] = useState<"" | "review" | "confirm" | "email" | "send">("");
  const [box, setBox] = useState<Outbox | null>(null);
  const [showMail, setShowMail] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const shown = review ?? plan?.review ?? null;
  const confirmed = plan?.ways ?? [];

  const changeYear = (y: string) => {
    setFye(y);
    setReview(null);
    setMail(null);
    setErr(null);
  };

  async function call(body: Record<string, unknown>) {
    const res = await fetch("/api/cosec/agm-method", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: c.slug, ...body }) });
    const j = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) throw new Error(typeof j?.error === "string" ? j.error : "That did not work. Please try again.");
    return j ?? {};
  }

  async function runReview(from?: string) {
    setErr(null);
    setBusy("review");
    try {
      const j = await call({ action: "review", fye, ...(!from && showPaste && paste.trim() ? { text: paste } : { path: from ?? path }) });
      const r = j.review as AgmReview;
      setReview(r);
      setTicked(suggestedWays(r));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That did not work.");
    } finally {
      setBusy("");
    }
  }

  /* 0431: reviewed by itself once, when a constitution is on file and this year has no review yet */
  const auto = useRef<string>("");
  useEffect(() => {
    if (!likely || picked !== null || plan?.review || review || busy) return;
    const key = `${fye}|${likely}`;
    if (auto.current === key) return;
    auto.current = key;
    void runReview(likely);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [likely, fye, plan?.review]);

  /* 0431: the constitution uploaded (or dragged) here goes on Documents, as on the Documents page, then is reviewed */
  async function uploadConstitution(files: FileList | null) {
    const f = files?.[0];
    if (fileIn.current) fileIn.current.value = "";
    if (!f) return;
    if (!/\.(pdf|docx)$/i.test(f.name)) return setErr("Please upload the constitution as a PDF or Word (.docx) file.");
    if (f.size > 26_214_400) return setErr("That file is over 25 MB.");
    setErr(null);
    setBusy("review");
    const at = `${c.slug}/${crypto.randomUUID()}/1-${safeFileName(f.name)}`;
    const ok = await uploader(storage)(at, f, f.type || "application/octet-stream").catch(() => false);
    if (!ok) {
      setBusy("");
      return setErr("The file could not be uploaded. Please try again.");
    }
    const sha256 = await sha256Hex(f);
    const msg = await save((x) => addDocuments(x, [{ ...documentFromFile(f.name, at, today, c.name), sha256: sha256 ?? undefined }]), "Constitution added to Documents");
    setBusy("");
    if (msg) return setErr(msg);
    setPicked(at);
    setPasting(false);
    await runReview(at);
  }

  async function confirm() {
    if (!review || !ticked.length) return setErr("Tick at least one way of holding the AGM.");
    setErr(null);
    setBusy("confirm");
    const ways = AGM_WAYS.filter((w) => ticked.includes(w)).slice(0, 3);
    const msg = await save((x) => withPlan(x, fye, (p) => ({ ...p, review, ways, confirmedOn: today })), "Options confirmed");
    setBusy("");
    if (msg) setErr(msg);
    else setReview(null);
  }

  /* 0433: this year's sends, the sender profiles and what this person may do */
  const loadBox = async (y = fye) => {
    try {
      setBox((await call({ action: "outbox", fye: y })) as unknown as Outbox);
    } catch {
      setBox(null);
    }
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when the year changes
    void loadBox(fye);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fye]);
  const sender = box ? senderOf(box.senders, c.data.senderId) : senderOf([SITE_SENDER], c.data.senderId);
  const ready = box ? (box.setUp ? sendReady(sender, box.microsoft) : { ok: false as const, why: "Sending from the dashboard is being set up. Download the draft instead." }) : null;

  async function requestSend() {
    setErr(null);
    setBusy("send");
    try {
      await call({ action: "request", fye, ways: confirmed, to });
      await loadBox();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That did not work.");
    } finally {
      setBusy("");
    }
  }
  async function decide(item: OutboxView, action: "approve" | "cancel") {
    setErr(null);
    setBusy("send");
    try {
      await call({ action, id: item.id, fye });
      if (action === "approve") {
        const msg = await save((x) => withPlan(x, fye, (p) => ({ ...p, askedOn: today, askedTo: item.to.join(", ").slice(0, 300) })), "AGM email sent");
        if (msg) setErr(msg);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That did not work.");
    } finally {
      await loadBox();
      setBusy("");
    }
  }
  async function changeSender(id: string) {
    const msg = await save((x) => ({ ...x, data: { ...x.data, senderId: id } }), "Sender changed");
    if (msg) setErr(msg);
  }

  async function makeEmail() {
    setErr(null);
    setBusy("email");
    try {
      const j = await call({ action: "email", fye, ways: confirmed, to });
      const blob = new Blob([String(j.eml)], { type: "message/rfc822" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(c.data.shortName || c.name).replace(/[^A-Za-z0-9 .-]+/g, "").trim()} - How will the AGM be held FY${fye.slice(0, 4)}.eml`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setMail({ link: String(j.link), subject: String(j.subject), html: String(j.html) });
      const msg = await save((x) => withPlan(x, fye, (p) => ({ ...p, askedOn: today, askedTo: to.trim().slice(0, 300) })), "Email ready");
      if (msg) setErr(msg);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That did not work.");
    } finally {
      setBusy("");
    }
  }

  const step = (n: number, done: boolean) => <span className={`agm-n${done ? " done" : ""}`}>{done ? <Icon name="check" size={13} /> : n}</span>;

  return (
    <section className="cs-box agm-team" aria-labelledby="agm-h" id="agm">
      <div className="agm-head">
        <h3 id="agm-h">
          <Icon name="calendar" size={15} /> How will the AGM be held?
        </h3>
        <label className="agm-year">
          <span>Financial year ended</span>
          <select className="cs-input" value={fye} onChange={(e) => changeYear(e.target.value)}>
            {years.map((y) => (
              <option key={y} value={y}>
                {longDay(y)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="cs-note">Before the AGM papers: the constitution is reviewed, the client or cosec is asked by email with only the ways it allows, and their answer fills the papers.</p>

      <ol className="agm-steps">
        {/* Step 1 */}
        <li>
          <div className="agm-st">
            {step(1, !!plan?.ways?.length)}
            <div>
              <b>Review the constitution</b>
              <small>{plan?.confirmedOn ? `Options confirmed on ${longDay(plan.confirmedOn)}: ${confirmed.map((w) => WAY[w].label).join(", ")}.` : docs.length ? "Read from the constitution on Documents, clause by clause, as soon as this page opens. You confirm the options before anything is sent." : "Upload or drag the constitution here (or paste its text): it is added to Documents and read clause by clause. You confirm the options before anything is sent."}</small>
            </div>
          </div>
          <div className="agm-body">
            {!showPaste ? (
              <div className="agm-row">
                <select className="cs-input" value={path} onChange={(e) => setPath(e.target.value)} aria-label="The constitution, from Documents">
                  <option value="">Choose the constitution from Documents</option>
                  {docs.map((d) => (
                    <option key={d.path} value={d.path}>
                      {d.title}
                      {d.date ? ` (${longDay(d.date)})` : ""}
                    </option>
                  ))}
                </select>
                <button type="button" className="fc-link" onClick={() => setPasting(true)}>
                  or paste the text
                </button>
              </div>
            ) : (
              <div className="agm-paste">
                <textarea className="cs-input" rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste the constitution's text here" aria-label="The constitution's text" />
                {docs.length > 0 && (
                  <button type="button" className="fc-link" onClick={() => setPasting(false)}>
                    Choose from Documents instead
                  </button>
                )}
              </div>
            )}
            <div className="agm-row">
              <button type="button" className="cs-btn" onClick={() => runReview()} disabled={busy !== "" || (showPaste ? paste.trim().length < 200 : !path)}>
                <Icon name="search" size={14} /> {busy === "review" ? "Reviewing…" : shown ? "Review again" : "Review the constitution"}
              </button>
              <label className={`cs-btn cs-upload${busy ? " off" : ""}`}>
                <Icon name="plus" size={14} /> {docs.length ? "Upload a newer constitution" : "Upload the constitution"}
                <input ref={fileIn} type="file" hidden disabled={busy !== ""} accept=".pdf,.docx" onChange={(e) => void uploadConstitution(e.target.files)} />
              </label>
            </div>

            {shown && (
              <div className="agm-review">
                <p className="cs-note">
                  {shown.doc} · read {shown.source === "ai" ? "by AI (quotes checked against the text)" : "by rule"} on {longDay(shown.on)}
                </p>
                <table className="agm-table">
                  <thead>
                    <tr>
                      {review && <th aria-label="Offer it" />}
                      <th>Way</th>
                      <th>Constitution</th>
                      <th>Clause and words</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.findings.map((f) => (
                      <tr key={f.way}>
                        {review && (
                          <td>
                            <input type="checkbox" checked={ticked.includes(f.way)} onChange={(e) => setTicked(e.target.checked ? [...ticked, f.way] : ticked.filter((w) => w !== f.way))} aria-label={`Offer ${WAY[f.way].label}`} />
                          </td>
                        )}
                        <td>
                          <b>{WAY[f.way].label}</b>
                        </td>
                        <td>
                          <span className={`agm-pill ${STATUS[f.status].cls}`}>{STATUS[f.status].label}</span>
                        </td>
                        <td>
                          {f.clause && <b className="agm-cl">{f.clause}</b>}
                          {f.quote && <q className="agm-q">{f.quote}</q>}
                          <small>{f.why}</small>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {shown.notes.length > 0 && (
                  <ul className="agm-notes">
                    {shown.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                )}
                {review && (
                  <button type="button" className="cs-btn gold" onClick={confirm} disabled={busy !== "" || !ticked.length}>
                    {busy === "confirm" ? "Saving…" : `Confirm ${ticked.length || ""} option${ticked.length === 1 ? "" : "s"} to offer`}
                  </button>
                )}
              </div>
            )}
          </div>
        </li>

        {/* Step 2 */}
        <li className={confirmed.length ? "" : "agm-off"}>
          <div className="agm-st">
            {step(2, !!plan?.askedOn)}
            <div>
              <b>Email the client or cosec</b>
              <small>
                {plan?.askedOn
                  ? `Email made on ${longDay(plan.askedOn)}${plan.askedTo ? ` for ${plan.askedTo}` : ""}.`
                  : `Only the confirmed option${confirmed.length === 1 ? "" : "s"}, one button each. ${ready?.ok ? `Sent from ${sender.fromAddress} once approved, or downloaded as a draft.` : `Downloads as a draft from ${sender.fromAddress} to send from Outlook.`}`}
              </small>
            </div>
          </div>
          {confirmed.length > 0 && (
            <div className="agm-body">
              {box && box.senders.length > 1 && (
                <label className="agm-row">
                  <span className="cs-note">Goes out as</span>
                  <select className="cs-input" value={sender.id} onChange={(e) => void changeSender(e.target.value)} aria-label="Goes out as">
                    {box.senders.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.brand} ({x.fromAddress})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="agm-row">
                <input className="cs-input" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Client's or cosec's email (commas for more than one)" aria-label="Send to" inputMode="email" />
                {ready?.ok && (
                  <button type="button" className="cs-btn gold" onClick={requestSend} disabled={busy !== "" || !to.includes("@")}>
                    <Icon name="mail" size={14} /> {busy === "send" ? "Working…" : "Send for approval"}
                  </button>
                )}
                <button type="button" className={`cs-btn${ready?.ok ? "" : " gold"}`} onClick={makeEmail} disabled={busy !== "" || !to.includes("@")}>
                  <Icon name="download" size={14} /> {busy === "email" ? "Making…" : ready?.ok ? "Download as a draft" : "Make the email"}
                </button>
              </div>
              <p className="cs-note small">
                {ready?.ok
                  ? `“Send for approval” sends a preview to ${sender.previewTo.join(", ")}; it reaches the client only when ${sender.approvers.length === 1 ? sender.approvers[0] : "one of the approvers"} presses “Approve and send”. It goes from ${sender.fromAddress}${sender.cc.length ? `, with ${sender.cc.join(", ")} copied` : ""}.`
                  : ready
                    ? ready.why
                    : ""}
              </p>
              {box?.items.slice(0, 4).map((o) => (
                <div className="agm-send" key={o.id}>
                  <div className="agm-row">
                    <span className={`cs-pill ${OUT_STATUS[o.status].cls}`}>{OUT_STATUS[o.status].label}</span>
                    <b>To {o.to.join(", ")}</b>
                  </div>
                  <p className="cs-note">
                    Asked by {o.requestedBy} on {when(o.requestedAt)}
                    {o.decidedBy ? ` · ${o.status === "cancelled" ? "cancelled" : o.status === "sent" ? "approved and sent" : "tried"} by ${o.decidedBy} on ${when(o.decidedAt)}` : ""}
                  </p>
                  {o.error && <p className="cs-warn">{o.error}</p>}
                  <div className="agm-row">
                    {o.rights.approve && (
                      <button type="button" className="cs-btn gold sm" disabled={busy !== ""} onClick={() => decide(o, "approve")}>
                        <Icon name="check" size={13} /> Approve and send
                      </button>
                    )}
                    {o.rights.cancel && (
                      <button type="button" className="cs-btn sm" disabled={busy !== ""} onClick={() => decide(o, "cancel")}>
                        Cancel
                      </button>
                    )}
                    <button type="button" className="fc-link" onClick={() => setShowMail(showMail === o.id ? null : o.id)}>
                      {showMail === o.id ? "Hide the email" : "Show the email"}
                    </button>
                    {o.status === "pending" && !o.rights.approve && <span className="cs-note small">Waiting for {sender.approvers.join(" or ") || "an approver"}.</span>}
                  </div>
                  {showMail === o.id && <iframe title={o.subject} srcDoc={o.html} sandbox="" className="agm-frame" />}
                </div>
              ))}
              {mail && (
                <div className="agm-mail">
                  <p className="cs-note">
                    The draft has downloaded: open it in Outlook, check it and send. The private link, for reference: <code>{mail.link}</code>
                  </p>
                  <iframe title={mail.subject} srcDoc={mail.html} sandbox="" className="agm-frame" />
                </div>
              )}
            </div>
          )}
        </li>

        {/* Step 3 */}
        <li className={plan?.askedOn || plan?.answer ? "" : "agm-off"}>
          <div className="agm-st">
            {step(3, !!plan?.answer)}
            <div>
              <b>Their answer</b>
              <small>{plan?.answer ? `On ${longDay(plan.answer.on)}: ${answerLine(plan.answer)}.` : plan?.askedOn ? "Waiting for their answer. It shows here, in the file's history and in Slack." : "Shows here once they press a button."}</small>
            </div>
          </div>
          {plan?.answer && <p className="cs-note agm-body">{plan.answer.way === "written" ? "Use “Members’ resolutions in lieu of AGM” below." : "The date, time and venue are filled into the AGM papers."}</p>}
        </li>
      </ol>

      {err && (
        <p className="cs-err" role="alert">
          {err}
        </p>
      )}
    </section>
  );
}
