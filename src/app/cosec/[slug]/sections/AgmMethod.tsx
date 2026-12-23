"use client";

import { useMemo, useState } from "react";
import { AGM_WAYS, WAY, answerLine, longDay, planOf, suggestedWays, withPlan } from "@/lib/cosec/agm-method";
import { lastFye } from "@/lib/cosec/generate";
import type { AgmReview, AgmWay } from "@/lib/cosec/types";
import Icon from "../../ui/Icon";
import { useFile } from "../../ui/kit";

/**
 * 0429: "How will the AGM be held?" on the Generate page (the team's only), in Rachel's three steps:
 *   1. AI reviews the constitution (a file on Documents, or pasted text) and the team confirms the options;
 *   2. the email to the client or cosec, with only those options (at most 3), one button each;
 *   3. their answer, which fills the date, time and venue of the AGM papers.
 */

const STATUS: Record<string, { label: string; cls: string }> = {
  allowed: { label: "Allowed", cls: "ok" },
  "not-allowed": { label: "Not allowed", cls: "bad" },
  check: { label: "To decide", cls: "warn" },
};
const LIKELY = /constitution|memorandum|articles|\bm&a\b|\bmaa\b/i;

export default function AgmMethod() {
  const { company: c, save, today } = useFile();
  const years = useMemo(() => {
    const last = lastFye(c.fye, today);
    const y = Number(last.slice(0, 4));
    return [0, 1, 2, 3].map((n) => `${y - n}${last.slice(4)}`);
  }, [c.fye, today]);
  const [fye, setFye] = useState(years[0]);
  const plan = planOf(c, fye);
  const docs = useMemo(() => [...(c.data.documents ?? [])].filter((d) => d.path).sort((a, b) => Number(LIKELY.test(b.title)) - Number(LIKELY.test(a.title))), [c.data.documents]);
  const [path, setPath] = useState(docs.find((d) => LIKELY.test(d.title))?.path ?? "");
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(!docs.length);
  const [review, setReview] = useState<AgmReview | null>(null);
  const [ticked, setTicked] = useState<AgmWay[]>([]);
  const [to, setTo] = useState("");
  const [mail, setMail] = useState<{ link: string; subject: string; html: string } | null>(null);
  const [busy, setBusy] = useState<"" | "review" | "confirm" | "email">("");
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

  async function runReview() {
    setErr(null);
    setBusy("review");
    try {
      const j = await call({ action: "review", fye, ...(showPaste && paste.trim() ? { text: paste } : { path }) });
      const r = j.review as AgmReview;
      setReview(r);
      setTicked(suggestedWays(r));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That did not work.");
    } finally {
      setBusy("");
    }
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
    <section className="cs-box agm-team" aria-labelledby="agm-h">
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
              <b>AI reviews the constitution</b>
              <small>{plan?.confirmedOn ? `Options confirmed on ${longDay(plan.confirmedOn)}: ${confirmed.map((w) => WAY[w].label).join(", ")}.` : "Reads how the AGM may be held, clause by clause. You confirm the options before anything is sent."}</small>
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
                      {d.date ? ` (${d.date})` : ""}
                    </option>
                  ))}
                </select>
                <button type="button" className="fc-link" onClick={() => setShowPaste(true)}>
                  or paste the text
                </button>
              </div>
            ) : (
              <div className="agm-paste">
                <textarea className="cs-input" rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste the constitution's text here" aria-label="The constitution's text" />
                {docs.length > 0 && (
                  <button type="button" className="fc-link" onClick={() => setShowPaste(false)}>
                    Choose from Documents instead
                  </button>
                )}
              </div>
            )}
            <button type="button" className="cs-btn" onClick={runReview} disabled={busy !== "" || (showPaste ? paste.trim().length < 200 : !path)}>
              <Icon name="search" size={14} /> {busy === "review" ? "Reviewing…" : shown ? "Review again" : "Review the constitution"}
            </button>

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
              <small>{plan?.askedOn ? `Email made on ${longDay(plan.askedOn)}${plan.askedTo ? ` for ${plan.askedTo}` : ""}.` : `Only the confirmed option${confirmed.length === 1 ? "" : "s"}, one button each. Downloads as a draft from fd.documents to send from Outlook.`}</small>
            </div>
          </div>
          {confirmed.length > 0 && (
            <div className="agm-body">
              <div className="agm-row">
                <input className="cs-input" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Client's or cosec's email (commas for more than one)" aria-label="Send to" inputMode="email" />
                <button type="button" className="cs-btn gold" onClick={makeEmail} disabled={busy !== "" || !to.includes("@")}>
                  <Icon name="mail" size={14} /> {busy === "email" ? "Making…" : "Make the email"}
                </button>
              </div>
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
