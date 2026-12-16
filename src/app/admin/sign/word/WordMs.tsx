"use client";

import { useState } from "react";
import type { WordMsStatus } from "@/lib/sign/word-exact";

/** 0405: status, Connect, Test and Disconnect for the Word conversion account. */
export default function WordMs({ initial, message }: { initial: WordMsStatus; message: string }) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState(message.startsWith("ok:") ? `Connected: ${message.slice(3)}. Press Test to check it.` : message);
  const [good, setGood] = useState(message.startsWith("ok:"));

  async function act(action: "test" | "disconnect") {
    if (action === "disconnect" && !confirm("Disconnect? Word files will use FD Sign's own converter until you connect again.")) return;
    setBusy(action);
    setNote("");
    try {
      const r = await fetch("/api/fd-sign/word-ms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; message?: string; status?: WordMsStatus; error?: string };
      if (j.status) setS(j.status);
      setGood(!!j.ok);
      setNote(action === "disconnect" ? "Disconnected." : j.message?.startsWith("ok:") ? `✓ Worked: ${j.message.slice(3)}.` : (j.message ?? j.error ?? "Something went wrong."));
    } finally {
      setBusy("");
    }
  }

  const box = { border: "1px solid #e5e5e5", borderRadius: 12, padding: 18, display: "grid", gap: 12, background: "#fff" } as const;
  if (!s.ready)
    return <div style={box}>Microsoft isn&rsquo;t set up on this site (ONPOINT_MS_CLIENT_ID, ONPOINT_MS_CLIENT_SECRET, ONPOINT_TOKEN_KEY and SUPABASE_SECRET_KEY in Vercel).</div>;
  if (!s.table)
    return (
      <div style={box}>
        Run <code>supabase/167_fd_sign_word_ms.sql</code> in Supabase, then reload this page.
      </div>
    );
  return (
    <div style={box}>
      <div>
        <b>Status: </b>
        {s.connected ? <span style={{ color: "#1d6b3a" }}>Connected ({s.account})</span> : <span>Not connected</span>}
      </div>
      {s.error && <div style={{ color: "#a4262c" }}>Last problem: {s.error}</div>}
      {note && <div style={{ color: good ? "#1d6b3a" : "#a4262c" }}>{note}</div>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {/* a full page load to Microsoft's sign-in, not a client-side link */}
        <form method="get" action="/api/fd-sign/word-ms/connect" style={{ margin: 0 }}>
          <button type="submit" className="fs-btn" style={{ background: "var(--gold)", borderColor: "var(--gold)", color: "#141416" }} disabled={!!busy}>
            {s.connected ? "Connect a different account" : "Connect Microsoft"}
          </button>
        </form>
        {s.connected && (
          <button className="fs-btn" disabled={!!busy} onClick={() => void act("test")}>
            {busy === "test" ? "Testing…" : "Test with a sample Word file"}
          </button>
        )}
        {s.connected && (
          <button className="fs-btn" disabled={!!busy} onClick={() => void act("disconnect")}>
            Disconnect
          </button>
        )}
      </div>
    </div>
  );
}
