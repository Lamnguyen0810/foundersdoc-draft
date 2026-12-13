"use client";

import Link from "next/link";
import { linkFor } from "@/lib/sign/link-who";
import { useCallback, useEffect, useState } from "react";
import { Ic } from "../ui";

/**
 * 0348: the list of FD Sign links (our own PowerForms): copy, open, edit, pause, and how many
 * people have signed through each. Founders Doc admins only.
 */
type Stats = { started: number; signed: number; last: string | null } | null;
type Row = {
  slug: string;
  title: string;
  active: boolean;
  url: string;
  first: {
    mode: "none" | "already" | "once" | "invite";
    name: string | null;
    title: string | null;
    email?: string | null;
  };
  fromFd: boolean;
  askFirst?: boolean;
  pageCount: number | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
  stats: Stats;
};
type BuiltIn = { slug: string; title: string; url: string; stats: Stats };

const day = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("en-SG", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

export default function LinksHome() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [builtIn, setBuiltIn] = useState<BuiltIn[]>([]);
  const [ready, setReady] = useState(true);
  const [ready154, setReady154] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState("");
  const [note, setNote] = useState("");
  /* 0381: making one person's own copy of a link (…?for=Jane Tan), so Slack can say whose copy was opened */
  const [forWho, setForWho] = useState<{ slug: string; name: string } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/fd-sign/links", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || "Could not load the links.");
    setRows(j.links ?? []);
    setBuiltIn(j.builtIn ?? []);
    setReady(j.ready !== false);
    setReady154(j.ready154 !== false);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first load of the list
    void load();
  }, [load]);

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      window.prompt("Copy this link:", url);
    }
  }
  async function copyFor(url: string) {
    if (!forWho) return;
    const personal = linkFor(url, forWho.name);
    if (!personal) return setErr("Type the person's name (2 letters or more).");
    setErr("");
    await copy(personal);
    setNote(`Copied the link for ${forWho.name.trim()}. Slack will say when their copy is opened. Send it only to them.`);
    setForWho(null);
  }
  /* 0381: one person's own copy of a link, so the Slack line can say whose copy was opened */
  const personal = (slug: string, url: string) =>
    forWho?.slug === slug ? (
      <form
        className="lk-u lk-for"
        onSubmit={(e) => {
          e.preventDefault();
          void copyFor(url);
        }}
      >
        <input
          autoFocus
          value={forWho.name}
          maxLength={60}
          placeholder="Who is it for? e.g. Jane Tan (Acme)"
          aria-label="Who this copy of the link is for"
          onChange={(e) => setForWho({ slug, name: e.target.value })}
        />
        <button type="submit" className="fds-btn sm gold">
          <Ic n="copy" s={14} />
          Copy their link
        </button>
        <button type="button" className="fds-btn sm" onClick={() => setForWho(null)}>
          Cancel
        </button>
      </form>
    ) : (
      <p className="lk-m lk-forhint">
        <button type="button" className="lk-linkbtn" onClick={() => setForWho({ slug, name: "" })}>
          Make a copy for one person
        </button>{" "}
        so Slack can tell you when that person opens it.
      </p>
    );

  async function toggle(r: Row) {
    setBusy(r.slug);
    const res = await fetch(
      `/api/fd-sign/links/${encodeURIComponent(r.slug)}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ active: !r.active }),
      },
    );
    const j = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) return setErr(j.error || "Could not change the link.");
    void load();
  }
  /* 0353: the person who signs first: a private link to copy, or email them again */
  async function first(r: Row, send: boolean) {
    setBusy(r.slug);
    setErr("");
    setNote("");
    const res = await fetch(
      `/api/fd-sign/links/${encodeURIComponent(r.slug)}/first`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(send ? { send: true } : {}),
      },
    );
    const j = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) return setErr(j.error || "Please try again.");
    if (j.live) return void load();
    if (send) setNote(`Emailed ${r.first.name} (${j.emailed}) again.`);
    if (j.url && !send) {
      await copy(j.url);
      setNote(
        `${r.first.name}'s private signing link is copied. Only send it to them.`,
      );
    }
  }
  async function move(b: BuiltIn) {
    setBusy(b.slug);
    const f = new FormData();
    f.set("meta", JSON.stringify({ builtIn: b.slug }));
    const res = await fetch("/api/fd-sign/links", { method: "POST", body: f });
    const j = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) return setErr(j.error || "Could not move the link.");
    void load();
  }

  return (
    <div className="fds wiz">
      <div className="fds-wtop">
        <div className="l">
          <Link className="x" href="/fd-sign" aria-label="Back to FD Sign">
            <Ic n="x" s={16} />
          </Link>
          Signing links
        </div>
        <span />
        <span className="lk-top-r">
          <Link className="fds-btn gold" href="/fd-sign/links/edit">
            <Ic n="plus" s={16} w={2} />
            New signing link
          </Link>
        </span>
      </div>

      <div className="fds-links">
        <div className="fds-wh">
          <h2>Signing links</h2>
          <p>
            One link that anyone can open to fill in their details and sign
            their own copy, like DocuSign PowerForms. You can sign once when you
            make the link, have someone else (e.g. your Director) sign it once
            first, or upload it already signed, so nobody signs each copy.
            Every signed copy shows in your FD Sign documents.
          </p>
        </div>
        {err && <div className="fds-err">{err}</div>}
        {note && <div className="fds-note">{note}</div>}
        {(!ready || !ready154) && (
          <div className="fds-err">
            Signing links are being set up: run supabase/153_fd_sign_links.sql
            and 154_fd_sign_links_for_everyone.sql in Supabase, then refresh.
          </div>
        )}

        {builtIn.map((b) => (
          <div className="fds-lk builtin" key={b.slug}>
            <div className="lk-t">
              <b>{b.title}</b>
              <span className="fds-pill on">Live</span>
              <span className="fds-pill">Built in</span>
            </div>
            <div className="lk-u">
              <code>{b.url}</code>
              <button className="fds-btn sm" onClick={() => void copy(b.url)}>
                <Ic n="copy" s={14} />
                {copied === b.url ? "Copied" : "Copy"}
              </button>
            </div>
            {personal(b.slug, b.url)}
            <p className="lk-m">
              {b.stats
                ? `${b.stats.signed} signed · ${b.stats.started} started`
                : ""}{" "}
              · Made in the code. Move it here to change it from the dashboard
              (the link stays the same).
            </p>
            <div className="lk-a">
              <button
                className="fds-btn sm gold"
                disabled={!ready || busy === b.slug}
                onClick={() => void move(b)}
              >
                {busy === b.slug ? "Moving…" : "Move to the dashboard"}
              </button>
            </div>
          </div>
        ))}

        {rows === null ? (
          <p className="fds-muted">Loading…</p>
        ) : rows.length === 0 && !builtIn.length ? (
          <div className="fds-empty">
            <div className="ic">
              <Ic n="copy" s={26} />
            </div>
            <h3>No signing links yet</h3>
            <p>
              Upload a document, place the boxes, and share one link with
              everyone who needs to sign it.
            </p>
            <Link className="fds-btn gold" href="/fd-sign/links/edit">
              <Ic n="plus" s={16} w={2} />
              New signing link
            </Link>
          </div>
        ) : (
          rows.map((r) => (
            <div className={`fds-lk ${r.active ? "" : "off"}`} key={r.slug}>
              <div className="lk-t">
                <b>{r.title}</b>
                {r.first.mode === "invite" ? (
                  <span className="fds-pill waiting">
                    Waiting for {r.first.name} to sign first
                  </span>
                ) : (
                  <span className={`fds-pill ${r.active ? "on" : ""}`}>
                    {r.active ? "Live" : "Paused"}
                  </span>
                )}
                {r.first.mode !== "none" && r.first.mode !== "invite" && (
                  <span className="fds-pill">
                    {r.first.mode === "once" ? "Signed once" : "Already signed"}
                    {r.first.name ? ` by ${r.first.name}` : ""}
                  </span>
                )}
                {r.fromFd && (
                  <span className="fds-pill">From Founders Doc</span>
                )}
                {r.askFirst && <span className="fds-pill">Asks who first</span>}
              </div>
              <div className="lk-u">
                <code>{r.url}</code>
                <button className="fds-btn sm" onClick={() => void copy(r.url)}>
                  <Ic n="copy" s={14} />
                  {copied === r.url ? "Copied" : "Copy"}
                </button>
                <a
                  className="fds-btn sm"
                  href={r.url}
                  target="_blank"
                  rel="noopener"
                >
                  <Ic n="eye" s={14} />
                  Open
                </a>
              </div>
              {personal(r.slug, r.url)}
              <p className="lk-m">
                {r.stats
                  ? `${r.stats.signed} signed · ${r.stats.started} started${r.stats.last ? ` · last ${day(r.stats.last)}` : ""}`
                  : ""}
                {r.updatedAt ? ` · changed ${day(r.updatedAt)}` : ""}
              </p>
              <div className="lk-a">
                <Link
                  className="fds-btn sm"
                  href={`/fd-sign/links/edit?slug=${encodeURIComponent(r.slug)}`}
                >
                  Edit
                </Link>
                <button
                  className="fds-btn sm"
                  disabled={busy === r.slug}
                  onClick={() => void toggle(r)}
                >
                  {r.active ? "Pause" : "Turn back on"}
                </button>
                {r.first.mode === "invite" && (
                  <>
                    <button
                      className="fds-btn sm"
                      disabled={busy === r.slug}
                      onClick={() => void first(r, false)}
                    >
                      <Ic n="copy" s={14} />
                      Copy {r.first.name}&rsquo;s signing link
                    </button>
                    <button
                      className="fds-btn sm"
                      disabled={busy === r.slug}
                      onClick={() => void first(r, true)}
                    >
                      Send to {r.first.name} again
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
