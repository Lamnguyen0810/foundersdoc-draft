"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { searchFile, type Hit, type OtherClient } from "@/lib/cosec/search";
import Icon from "./Icon";
import { useFile } from "./kit";
import { HEAD_SLOT } from "./Frame";

/**
 * The bar above a client's file (0371): back to the list, "Search anything"
 * on this file (press / to start typing), and for the team a switcher to
 * jump straight to another client. 0389: the search bar sits on the white
 * bar at the top of the page, where the ESOP dashboard keeps its own tools.
 */

export type SwitchClient = OtherClient & { badge: number };

function Search({ others }: { others: SwitchClient[] }) {
  const { company, today, team, self } = useFile();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchFile(company, q, today, { team, self, others }), [company, q, today, team, self, others]);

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
          placeholder={team || self ? "Search this file" : "Search your dashboard"}
          aria-label={team || self ? "Search this file" : "Search your dashboard"}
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
        </div>
      )}
    </div>
  );
}

export default function TopBar({ clients }: { clients: SwitchClient[] }) {
  const { team } = useFile();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the bar is in the page only after it is drawn
    setSlot(document.getElementById(HEAD_SLOT));
  }, []);
  return (
    <>
      {slot && createPortal(<Search others={team ? clients : []} />, slot)}
      {team && (
        <div className="cs-topbar">
          <Link className="cs-crumb" href="/cosec">
            <Icon name="back" size={14} /> All clients
          </Link>
        </div>
      )}
    </>
  );
}
