"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import SlotPicker from "../../SlotPicker";
import I from "../../icons";
import { sgDay } from "../../[slug]/BookFlow";

/** Move or cancel a booked call (0393), until 1 Business Day before it. */
export default function Manage({ token, slug, today, canChange, deadline, paid }: { token: string; slug: string; today: string; canChange: boolean; deadline: string; paid: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"" | "move" | "cancel">("");
  const [pick, setPick] = useState<{ start: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  async function send(body: object, done: string) {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/booking/manage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token, ...body }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return setErr(j.error || "Something went wrong. Please try again.");
      setOk(done);
      setMode("");
      setPick(null);
      router.refresh();
    } catch {
      setErr("Something went wrong. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!canChange)
    return (
      <div className="bk-card-note">
        <b>It is now less than 1 Business Day before the call</b>
        <span>The call can no longer be moved or cancelled online and is non-refundable. If something has come up, please reply to your confirmation email.</span>
      </div>
    );

  return (
    <div>
      {ok && (
        <p className="bk-ok" role="status" style={{ marginBottom: 16 }}>
          {ok}
        </p>
      )}
      {err && (
        <p className="bk-err" role="alert" style={{ marginBottom: 16 }}>
          {err}
        </p>
      )}
      {mode === "" && (
        <>
          <div className="bk-actions">
            <button type="button" className="bk-btn gold" onClick={() => setMode("move")}>
              <I n="calendar" /> Move to another time
            </button>
            <button type="button" className="bk-btn danger" onClick={() => setMode("cancel")}>
              Cancel the call
            </button>
          </div>
          <p className="bk-note" style={{ marginTop: 14 }}>
            You can move or cancel online until {deadline} (Singapore time).
          </p>
        </>
      )}
      {mode === "move" && (
        <div className="bk-main">
          <SlotPicker slug={slug} today={today} token={token} value={pick?.start ?? null} onPick={(start, label) => setPick({ start, label })} />
          <div className="bk-actions" style={{ marginTop: 20 }}>
            <button type="button" className="bk-btn line" onClick={() => setMode("")}>
              Keep the current time
            </button>
            <button type="button" className="bk-btn gold" disabled={!pick || busy} onClick={() => pick && send({ action: "move", start: pick.start }, "Your call has been moved. A new confirmation is on its way.")}>
              {busy ? "One moment…" : pick ? `Move to ${sgDay(pick.start)}, ${pick.label}` : "Choose a new time"}
            </button>
          </div>
        </div>
      )}
      {mode === "cancel" && (
        <div className="bk-card-note">
          <b>Cancel this call?</b>
          <span>{paid ? "We will refund your payment to the card you used." : "The time will be freed for someone else."}</span>
          <div className="bk-actions" style={{ marginTop: 8 }}>
            <button type="button" className="bk-btn line" onClick={() => setMode("")}>
              Keep the call
            </button>
            <button type="button" className="bk-btn danger" disabled={busy} onClick={() => send({ action: "cancel" }, "Your call has been cancelled. A confirmation is on its way.")}>
              {busy ? "One moment…" : "Yes, cancel the call"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
