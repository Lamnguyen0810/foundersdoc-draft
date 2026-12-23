"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SUGGESTED, SUGGESTED_CLIENT, type Answer } from "@/lib/cosec/assistant";
import Icon from "./Icon";
import { useFile } from "./kit";
import { ASK_EVENT } from "./ask";

/**
 * The assistant (0371): a button in the corner that opens a small chat about
 * THIS client's file: what is due, who the officers are, what is unpaid,
 * what is waiting on whom. Answers come from the file (api/cosec/assistant);
 * it is not legal advice and it changes nothing.
 */

type Msg = { from: "you"; text: string } | ({ from: "fd" } & Answer) | { from: "fd"; text: string; error: true };

export default function Assistant() {
  const { company, team, self } = useFile();
  /* 0434: a client is spoken to about their own company, with their own questions */
  const mine = !team && !self;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy]);

  /* Kept in refs so the ask below never asks twice or misses the latest slug. */
  const busyRef = useRef(false);
  const ask = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || busyRef.current) return;
      busyRef.current = true;
      setQ("");
      setMsgs((m) => [...m, { from: "you", text: question }]);
      setBusy(true);
      try {
        const res = await fetch("/api/cosec/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: company.slug, question }) });
        const j = (await res.json().catch(() => null)) as { answer?: Answer; error?: string } | null;
        if (!res.ok || !j?.answer) throw new Error(j?.error ?? "That did not work. Try again.");
        setMsgs((m) => [...m, { from: "fd", ...(j.answer as Answer) }]);
      } catch (e) {
        setMsgs((m) => [...m, { from: "fd", text: e instanceof Error ? e.message : "That did not work. Try again.", error: true }]);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [company.slug],
  );

  /* The Overview's Ask bar, the search box and the side menu open it (ui/ask.ts). */
  useEffect(() => {
    const on = (e: Event) => {
      setOpen(true);
      const question = (e as CustomEvent<string | undefined>).detail;
      if (question) void ask(question);
    };
    window.addEventListener(ASK_EVENT, on);
    return () => window.removeEventListener(ASK_EVENT, on);
  }, [ask]);

  return (
    <>
      {open && (
        <section className="cs-chat" role="dialog" aria-label={mine ? "Ask about your dashboard" : "Ask about this file"}>
          <header>
            <span className="cs-chat-ic">
              <Icon name="sparkle" />
            </span>
            <span>
              <b>{mine ? "Ask about your dashboard" : "Ask about this file"}</b>
              <small>{company.name}</small>
            </span>
            <button type="button" className="cs-icon-btn" aria-label="Close" onClick={() => setOpen(false)}>
              <Icon name="x" />
            </button>
          </header>
          <div className="cs-chat-body" aria-live="polite">
            {!msgs.length && (
              <div className="cs-chat-hi">
                <p>{mine ? "Ask what is due, who your officers are, what is unpaid or what we are waiting for. I answer from your company's dashboard." : "Ask what is due, who the officers are, what is unpaid or what is waiting on whom. I answer from this client's file."}</p>
                <div className="cs-chips">
                  {(mine ? SUGGESTED_CLIENT : SUGGESTED).map((s) => (
                    <button key={s} type="button" onClick={() => void ask(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) =>
              m.from === "you" ? (
                <p key={i} className="you">
                  {m.text}
                </p>
              ) : (
                <div key={i} className={`fd${"error" in m ? " err" : ""}`}>
                  <p>{m.text}</p>
                  {"links" in m && m.links?.length ? (
                    <p className="cs-chat-go">
                      {m.links.map((l) => (
                        <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>
                          {l.label} <Icon name="arrow" size={12} />
                        </Link>
                      ))}
                    </p>
                  ) : null}
                </div>
              ),
            )}
            {busy && (
              <div className="fd wait" aria-label="Looking at the file">
                <i />
                <i />
                <i />
              </div>
            )}
            <div ref={end} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(q);
            }}
          >
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question" aria-label="Ask a question" maxLength={400} />
            <button type="submit" className="cs-btn gold" disabled={busy || !q.trim()} aria-label="Send">
              <Icon name="send" />
            </button>
          </form>
          <p className="cs-chat-foot">{mine ? "Answers come from your dashboard only. Not legal advice." : "Answers come from this file only. Not legal advice."}</p>
        </section>
      )}
      <button type="button" className={`cs-chat-btn${open ? " on" : ""}`} aria-expanded={open} aria-label={open ? "Close the assistant" : mine ? "Ask about your dashboard" : "Ask about this file"} title={mine ? "Ask about your dashboard" : "Ask about this file"} onClick={() => setOpen((o) => !o)}>
        <Icon name={open ? "x" : "sparkle"} size={20} />
        {!open && <span>{mine ? "Ask about your dashboard" : "Ask about this file"}</span>}
      </button>
    </>
  );
}
