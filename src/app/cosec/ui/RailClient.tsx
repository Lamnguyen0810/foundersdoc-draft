"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Icon from "./Icon";
import { initials } from "./format";
import type { SwitchClient } from "./TopBar";

/**
 * The client you are in, at the top of the side menu (0373): its initials and
 * name, and for the team a menu to switch straight to another client, with
 * how many things need attention there.
 */
export default function RailClient({ current, clients, sub }: { current: { slug: string; name: string }; clients: SwitchClient[]; sub: string }) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const [q, setQ] = useState("");
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const can = clients.length > 1;

  useEffect(() => {
    if (!at) return;
    const out = (e: MouseEvent) => !btn.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node) && setAt(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAt(null);
    const gone = () => setAt(null);
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", gone);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", gone);
    };
  }, [at]);

  function toggle() {
    if (at) return setAt(null);
    const r = btn.current?.getBoundingClientRect();
    if (r) setAt({ left: r.left, top: r.bottom + 6 });
  }
  const needle = q.trim().toLowerCase();
  const shown = clients.filter((c) => !needle || `${c.name} ${c.uen ?? ""}`.toLowerCase().includes(needle));
  const elsewhere = clients.filter((c) => c.slug !== current.slug).reduce((n, c) => n + c.badge, 0);

  const inner = (
    <>
      <span className="cs-av sm gold">{initials(current.name)}</span>
      <span className="t">
        <b>{current.name}</b>
        <small>{sub}</small>
      </span>
      {can && elsewhere > 0 && <b className="cs-badge bad">{elsewhere}</b>}
      {can && <Icon name="chevD" size={14} />}
    </>
  );
  if (!can) return <div className="cs-railclient">{inner}</div>;
  return (
    <>
      <button ref={btn} type="button" className="cs-railclient" aria-haspopup="menu" aria-expanded={!!at} title="Switch client" onClick={toggle}>
        {inner}
      </button>
      {at &&
        createPortal(
          <div ref={menu} className="cs-menu cs-switch-list" role="menu" style={{ left: at.left, top: at.top }}>
            {clients.length > 6 && (
              <label className="cs-search">
                <Icon name="search" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a client" aria-label="Find a client" />
              </label>
            )}
            <div className="cs-switch-rows">
              {shown.map((c) => (
                <Link key={c.slug} href={`/cosec/${c.slug}`} role="menuitem" className={c.slug === current.slug ? "on" : undefined} onClick={() => setAt(null)}>
                  <span className="cs-av sm gold">{initials(c.name)}</span>
                  <span className="t">
                    <b>{c.name}</b>
                    {c.uen && <small>UEN {c.uen}</small>}
                  </span>
                  {c.slug === current.slug ? <Icon name="check" size={14} /> : c.badge > 0 ? <b className="cs-badge bad">{c.badge}</b> : null}
                </Link>
              ))}
              {!shown.length && <p className="cs-find-none">No client matches.</p>}
            </div>
            <Link className="cs-switch-all" href="/cosec" onClick={() => setAt(null)}>
              <Icon name="building" size={14} /> All clients
            </Link>
          </div>,
          document.body,
        )}
    </>
  );
}
