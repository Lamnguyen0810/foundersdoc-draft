"use client";

import { useState } from "react";
import { WAY, answerLine, isWay } from "@/lib/cosec/agm-method";
import type { AgmLinkView } from "@/lib/cosec/agm-method-server";
import type { AgmWay } from "@/lib/cosec/types";

/**
 * 0429: the page behind the "How will the AGM be held?" email. Pick one of the offered ways (the button pressed
 * in the email is picked already); a physical meeting asks for the venue, date and time, a hybrid or virtual
 * one for the date and time. Then Submit. The answer can be changed later from the same link.
 */
export default function AgmAnswer({ token, view, brand, initial }: { token: string; view: AgmLinkView; brand: string; initial?: string }) {
  const start: AgmWay | null = view.answer?.way ?? (isWay(initial) && view.ways.includes(initial) ? initial : view.ways.length === 1 ? view.ways[0] : null);
  const [way, setWay] = useState<AgmWay | null>(start);
  const [venue, setVenue] = useState(view.answer?.venue ?? (start === "physical" ? (view.office ?? "") : ""));
  const [date, setDate] = useState(view.answer?.date ?? "");
  const [time, setTime] = useState(view.answer?.time ?? "");
  const [link, setLink] = useState(view.answer?.link ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(view.answer ? answerLine({ ...view.answer, on: "" }) : null);
  const [editing, setEditing] = useState(!view.answer);

  const choose = (w: AgmWay) => {
    setWay(w);
    setErr(null);
    if (w === "physical" && !venue && view.office) setVenue(view.office);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!way) return setErr("Please choose one of the options.");
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/cosec/agm-answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: token, way, venue, date, time, link }) });
      const j = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) return setErr(j?.error ?? "Could not save your answer. Please try again.");
      setDone(answerLine({ way, venue, date, time, link, on: "" }));
      setEditing(false);
    } catch {
      setErr("Could not reach the server. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!editing && done)
    return (
      <section className="cs-box agm-done" role="status">
        <h2>Thank you. We have your answer.</h2>
        <p>
          The AGM will be held by <b>{done}</b>.
        </p>
        <p className="cs-note">We will prepare the AGM papers on this basis and send them to you. If anything changes, you can update your answer here.</p>
        <button type="button" className="cs-btn" onClick={() => setEditing(true)}>
          Change my answer
        </button>
      </section>
    );

  return (
    <form className="agm-form" onSubmit={submit} noValidate>
      <p className="agm-lead">Based on the company&apos;s constitution, the AGM may be held in {view.ways.length === 1 ? "the way below" : `one of the ${view.ways.length} ways below`}. Please choose one.</p>
      <div className="agm-ways" role="radiogroup" aria-label="How the AGM will be held">
        {view.ways.map((w) => (
          <button key={w} type="button" role="radio" aria-checked={way === w} className={`agm-way${way === w ? " on" : ""}`} onClick={() => choose(w)}>
            <span className="agm-dot" aria-hidden="true" />
            <span>
              <b>{WAY[w].label}</b>
              <small>{WAY[w].about}</small>
            </span>
          </button>
        ))}
      </div>

      {(way === "physical" || way === "virtual") && (
        <section className="cs-box agm-details">
          <h2>{way === "physical" ? "Where and when?" : "When?"}</h2>
          <div className="agm-grid">
            {way === "physical" && (
              <label className="agm-full">
                <span>Venue (full address)</span>
                <input id="agm-venue" className="cs-input" value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={300} placeholder="e.g. 10 Example Road, #05-01, Singapore 123456" autoComplete="street-address" />
              </label>
            )}
            <label>
              <span>Date</span>
              <input id="agm-date" className="cs-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label>
              <span>Time</span>
              <input id="agm-time" className="cs-input" value={time} onChange={(e) => setTime(e.target.value)} maxLength={40} placeholder="e.g. 10am" />
            </label>
            {way === "virtual" && (
              <>
                <label className="agm-full">
                  <span>Meeting link (optional)</span>
                  <input id="agm-link" className="cs-input" value={link} onChange={(e) => setLink(e.target.value)} maxLength={300} placeholder="https://" inputMode="url" />
                </label>
                <label className="agm-full">
                  <span>Place for those attending in person (optional, for a hybrid meeting)</span>
                  <input id="agm-hybrid" className="cs-input" value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={300} />
                </label>
              </>
            )}
          </div>
        </section>
      )}

      {way === "written" && <p className="cs-note agm-note">No meeting is needed: we will prepare the members&apos; resolutions in writing for signing.</p>}

      {err && (
        <p className="cs-err" role="alert">
          {err}
        </p>
      )}
      <div className="agm-actions">
        <button type="submit" className="cs-btn gold agm-submit" disabled={busy || !way}>
          {busy ? "Saving…" : "Submit"}
        </button>
        {done && (
          <button type="button" className="cs-btn" onClick={() => setEditing(false)}>
            Cancel
          </button>
        )}
      </div>
      <p className="cs-note agm-small">Only people with the link in our email can open this page. Your answer goes to the {brand} team.</p>
    </form>
  );
}
