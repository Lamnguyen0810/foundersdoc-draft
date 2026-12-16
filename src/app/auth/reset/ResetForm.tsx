"use client";

import Link from "next/link";
import { useState } from "react";

/** 0404: new password twice, saved by /auth/reset/save. */
export default function ResetForm({ minLength }: { minLength: number }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const tooShort = pw.length > 0 && pw.length < minLength;
  const mismatch = again.length > 0 && pw !== again;
  const ready = pw.length >= minLength && pw === again && !busy;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/auth/reset/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error || "Your password couldn't be changed. Please try again.");
      setDone(true);
      setPw("");
      setAgain("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your password couldn't be changed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <div style={{ display: "grid", gap: 16, marginTop: 8 }}>
        <p className="note note-ok">Your password has been changed. You&rsquo;re signed in, and next time you can sign in with the new password.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: 0 }}>
          <Link className="btn btn-gold" href="/draft">
            Go to FD AI
          </Link>
          <Link className="btn" href="/fd-sign">
            Go to FD Sign
          </Link>
        </p>
      </div>
    );

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 16, marginTop: 8 }}>
      <label style={{ display: "block" }}>
        <span className="field-label">New password</span>
        <input className="input" type="password" autoComplete="new-password" required autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
        <span className="hint" style={{ display: "block", marginTop: 6, fontSize: 13, opacity: 0.75 }}>
          At least {minLength} characters. Three unrelated words make a strong, easy-to-remember password.
        </span>
      </label>
      <label style={{ display: "block" }}>
        <span className="field-label">New password again</span>
        <input className="input" type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
      </label>
      {tooShort && <p className="note note-warn">That is shorter than {minLength} characters.</p>}
      {mismatch && <p className="note note-warn">The two passwords don&rsquo;t match.</p>}
      {error && <p className="note note-warn">{error}</p>}
      <button className="btn btn-gold" type="submit" disabled={!ready} style={{ width: "100%" }}>
        {busy ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
