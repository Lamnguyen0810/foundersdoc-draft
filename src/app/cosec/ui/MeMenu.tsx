"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon, { type IconName } from "./Icon";
import { askAssistant } from "./ask";

/**
 * 0434: the round badge on the top bar opens a small menu: who is signed in, the pages people go to most,
 * the assistant, help, light or dark, back to FD AI and sign out. It opens when the pointer rests on it, or on
 * a click or Enter, and closes on Escape, a click elsewhere or when the pointer leaves.
 */

export type MeLink = { label: string; href: string; icon: IconName };
export type Me = { initials: string; title: string; sub?: string; links: MeLink[]; assistant?: boolean };

export default function MeMenu({ me, onTheme }: { me: Me; onTheme: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const hold = () => {
    if (timer.current) clearTimeout(timer.current);
    setOpen(true);
  };
  const leave = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), 220);
  };

  return (
    <div className="cs-me" ref={box} onMouseEnter={hold} onMouseLeave={leave}>
      <button type="button" className="cs-headav" aria-haspopup="menu" aria-expanded={open} aria-label={`Account menu: ${me.title}`} onClick={() => setOpen((o) => !o)}>
        {me.initials}
      </button>
      {open && (
        <div className="cs-me-pop" role="menu">
          <div className="cs-me-who">
            <span className="cs-headav" aria-hidden="true">
              {me.initials}
            </span>
            <span>
              <b>{me.title}</b>
              {me.sub && <small>{me.sub}</small>}
            </span>
          </div>
          <div className="cs-me-list">
            {me.links.map((l) => (
              <Link key={l.href + l.label} href={l.href} role="menuitem" onClick={() => setOpen(false)}>
                <Icon name={l.icon} size={15} /> {l.label}
              </Link>
            ))}
            {me.assistant && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  askAssistant();
                }}
              >
                <Icon name="sparkle" size={15} /> Ask the assistant
              </button>
            )}
          </div>
          <div className="cs-me-list">
            <a href="mailto:fd.legal@foundersdoc.com?subject=Company%20secretarial%20dashboard" role="menuitem">
              <Icon name="mail" size={15} /> Help and contact
            </a>
            <button type="button" role="menuitem" onClick={onTheme}>
              <Icon name="moon" size={15} /> Light or dark
            </button>
            <Link href="/draft" role="menuitem">
              <Icon name="back" size={15} /> Back to FD AI
            </Link>
          </div>
          <form action="/auth/signout" method="post" className="cs-me-list">
            <button type="submit" role="menuitem">
              <Icon name="logout" size={15} /> Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
