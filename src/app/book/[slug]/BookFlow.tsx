"use client";

import { useState } from "react";
import SlotPicker from "../SlotPicker";
import I from "../icons";

/** The three steps of booking one call (0393): a time, your details, pay. */

type Props = { slug: string; name: string; price: string; paid: boolean; today: string; unpaid: boolean };
type Picked = { start: string; label: string } | null;

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Wednesday 16 December" for a time, in Singapore */
export function sgDay(iso: string) {
  const d = new Date(Date.parse(iso) + 8 * 3_600_000);
  return `${DAYS[(d.getUTCDay() + 6) % 7]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export default function BookFlow({ slug, name, price, paid, today, unpaid }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [pick, setPick] = useState<Picked>(null);
  const [f, setF] = useState({ name: "", email: "", company: "", queries: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(unpaid ? "The payment was not completed, so the time was not booked. You can choose a time again." : "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pick) return;
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/booking/book", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: slug, start: pick.start, ...f }) });
      const j = (await r.json().catch(() => ({}))) as { pay?: string; done?: string; error?: string };
      if (j.pay || j.done) return window.location.assign((j.pay || j.done)!);
      setErr(j.error || "Something went wrong. Please try again.");
      if (r.status === 409) {
        setPick(null);
        setStep(1);
      }
    } catch {
      setErr("Something went wrong. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="bk-main">
      <div className="bk-steps" aria-hidden="true">
        <span className={step === 1 ? "on" : "done"}>1. Time</span>
        <span className={step === 2 ? "on" : ""}>2. Your details</span>
        <span>{paid ? "3. Pay" : "3. Confirm"}</span>
      </div>
      {err && (
        <p className="bk-err" role="alert" style={{ marginBottom: 16 }}>
          {err}
        </p>
      )}
      {step === 1 ? (
        <>
          <SlotPicker slug={slug} today={today} value={pick?.start ?? null} onPick={(start, label) => setPick({ start, label })} />
          <div className="bk-actions" style={{ marginTop: 20 }}>
            <button type="button" className="bk-btn gold" disabled={!pick} onClick={() => setStep(2)}>
              {pick ? `Continue with ${sgDay(pick.start)}, ${pick.label}` : "Choose a time"} <I n="arrow" />
            </button>
          </div>
        </>
      ) : (
        <form className="bk-form" onSubmit={submit}>
          <div className="bk-row">
            <label className="bk-field">
              <span>Your name</span>
              <input required autoComplete="name" value={f.name} onChange={set("name")} maxLength={120} />
            </label>
            <label className="bk-field">
              <span>Email</span>
              <input required type="email" autoComplete="email" value={f.email} onChange={set("email")} maxLength={200} />
            </label>
          </div>
          <label className="bk-field">
            <span>
              Company <em>(optional)</em>
            </span>
            <input autoComplete="organization" value={f.company} onChange={set("company")} maxLength={160} />
          </label>
          <label className="bk-field">
            <span>
              Your legal queries <em>(you can also send them later)</em>
            </span>
            <textarea value={f.queries} onChange={set("queries")} maxLength={4000} placeholder="What would you like to cover on the call?" />
          </label>
          <p className="bk-note">Please send the documents and the specific queries at least 12 hours in advance. You can reply to your confirmation email with them.</p>
          <div className="bk-actions">
            <button type="button" className="bk-btn line" onClick={() => setStep(1)}>
              <I n="back" /> Back
            </button>
            <button type="submit" className="bk-btn gold" disabled={busy}>
              {busy ? "One moment…" : paid ? `Pay ${price} and book` : "Book the call"} {!busy && <I n="arrow" />}
            </button>
            {paid && (
              <span className="bk-secure">
                <I n="lock" /> Secure payment on Stripe
              </span>
            )}
          </div>
          <p className="bk-note">
            {name} on {pick ? `${sgDay(pick.start)}, ${pick.label}` : ""} (Singapore time). By booking you agree to our <a href="/terms-of-service">Terms of Service</a>.
          </p>
        </form>
      )}
    </div>
  );
}
