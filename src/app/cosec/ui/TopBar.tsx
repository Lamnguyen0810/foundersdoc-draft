"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { searchFile, type Hit, type OtherClient } from "@/lib/cosec/search";
import Icon from "./Icon";
import { useFile } from "./kit";
import { askAssistant } from "./ask";

/**
 * The bar above a client's file (0371): back to the list, "Search anything"
 * on this file (press / to start typing), and for the team a switcher to
 * jump straight to another client.
 */

export type SwitchClient = OtherClient & { badge: number };

function Search({ others }: { others: SwitchClient[] }) {
  const { company, today, team } = useFile();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchFile(company, q, today, { team, others }), [company, q, today, team, others]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
      if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    const out = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", out);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("mousedown", out);
    };
  }, []);

  function go(h: Hit) {
    setOpen(false);
    setQ("");
    (document.activeElement as HTMLElement | null)?.blur();
    if (/^https:\/\//.test(h.href)) window.open(h.href, "_blank", "noopener,noreferrer");
    else router.push(h.href);
  }
  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAt((n) => Math.min(hits.length - 1, n + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAt((n) => Math.max(0, n - 1));
    } else if (e.key === "Enter" && hits[at]) {
      e.preventDefault();
      go(hits[at]);
    } else if (e.key === "Enter" && q.trim()) {
      e.preventDefault();
      setOpen(false);
      askAssistant(q.trim());
      setQ("");
    } else if (e.key === "Escape") {
      setOpen(false);
      input.current?.blur();
    }
  }

  const groups = Array.from(new Set(hits.map((h) => h.group)));
  return (
    <div className="cs-find" ref={box}>
      <label className="cs-search">
        <Icon name="search" />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setAt(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          placeholder="Search this file"
          aria-label="Search this file"
          role="combobox"
          aria-expanded={open && !!q.trim()}
          aria-controls="cs-find-list"
          autoComplete="off"
        />
        <kbd>/</kbd>
      </label>
      {open && q.trim() && (
        <div className="cs-find-list" id="cs-find-list" role="listbox">
          {hits.length ? (
            groups.map((g) => (
              <div key={g}>
                <p className="cs-find-g">{g}</p>
                {hits
                  .map((h, i) => ({ h, i }))
                  .filter(({ h }) => h.group === g)
                  .map(({ h, i }) => (
                    <button key={`${h.group}-${h.label}-${i}`} type="button" role="option" aria-selected={i === at} className={i === at ? "on" : undefined} onMouseEnter={() => setAt(i)} onClick={() => go(h)}>
                      <b>{h.label}</b>
                      {h.sub && <span>{h.sub}</span>}
                    </button>
                  ))}
              </div>
            ))
          ) : (
            <p className="cs-find-none">Nothing on this file matches “{q.trim()}”.</p>
          )}
          <button
            type="button"
            className="cs-find-ask"
            onClick={() => {
              const question = q.trim();
              setOpen(false);
              setQ("");
              askAssistant(question);
            }}
          >
            <Icon name="sparkle" size={14} />
            <b>Ask the assistant</b>
            <span>“{q.trim()}”</span>
          </button>
        </div>
      )}
    </div>
  );
}

function Switcher({ clients }: { clients: SwitchClient[] }) {
  const { company } = useFile();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const needle = q.trim().toLowerCase();
  const shown = clients.filter((c) => !needle || `${c.name} ${c.uen ?? ""}`.toLowerCase().includes(needle));
  const elsewhere = clients.filter((c) => c.slug !== company.slug).reduce((n, c) => n + c.badge, 0);
  return (
    <div className="cs-switch" ref={box}>
      <button type="button" className="cs-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="switch" /> <span className="lbl">Switch client</span>
        {elsewhere > 0 && <b className="cs-badge bad">{elsewhere}</b>}
        <Icon name="chevD" size={14} />
      </button>
      {open && (
        <div className="cs-switch-list" role="menu">
          {clients.length > 6 && (
            <label className="cs-search">
              <Icon name="search" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a client" aria-label="Find a client" />
            </label>
          )}
          <div className="cs-switch-rows">
            {shown.map((c) => (
              <Link key={c.slug} href={`/cosec/${c.slug}`} role="menuitem" className={c.slug === company.slug ? "on" : undefined} onClick={() => setOpen(false)}>
                <span>
                  <b>{c.name}</b>
                  {c.uen && <small>UEN {c.uen}</small>}
                </span>
                {c.slug === company.slug ? <Icon name="check" size={14} /> : c.badge > 0 ? <b className="cs-badge bad">{c.badge}</b> : null}
              </Link>
            ))}
            {!shown.length && <p className="cs-find-none">No client matches.</p>}
          </div>
          <Link className="cs-switch-all" href="/cosec" onClick={() => setOpen(false)}>
            <Icon name="building" size={14} /> All clients
          </Link>
        </div>
      )}
    </div>
  );
}

export default function TopBar({ clients }: { clients: SwitchClient[] }) {
  const { team } = useFile();
  return (
    <div className="cs-topbar">
      {team ? (
        <Link className="cs-crumb" href="/cosec">
          <Icon name="back" size={14} /> All clients
        </Link>
      ) : (
        <span />
      )}
      <Search others={team ? clients : []} />
      {team && clients.length > 0 && <Switcher clients={clients} />}
    </div>
  );
}
