"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "./Icon";
import { askAssistant } from "./ask";

/**
 * The side rail's links (0368). The page you are on is marked with the gold
 * bar on the left (aria-current), so it is always clear where you are.
 *
 * 0371: a group can keep its less-used pages under "More" (a small menu
 * beside the rail). The page you are on is always shown in the rail itself,
 * even when it lives under More. On a phone every page is in the bar.
 */

export type NavItem = { href: string; label: string; icon: IconName; badge?: number; tone?: "bad" | "warn"; exact?: boolean };
/** `ask`: the group ends with "Ask the assistant" (a client's file only). */
export type NavGroup = { title: string; items: NavItem[]; more?: NavItem[]; ask?: boolean };

function More({ items, on }: { items: NavItem[]; on: (i: NavItem) => boolean }) {
  const [at, setAt] = useState<{ left: number; bottom: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setAt(null), []);

  useEffect(() => {
    if (!at) return;
    const out = (e: MouseEvent) => !btn.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node) && close();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [at, close]);

  function toggle() {
    if (at) return close();
    const r = btn.current?.getBoundingClientRect();
    if (r) setAt({ left: r.right + 10, bottom: Math.max(12, window.innerHeight - r.bottom) });
  }

  return (
    <>
      <button ref={btn} type="button" className="cs-navmore" aria-haspopup="menu" aria-expanded={!!at} title="More" onClick={toggle}>
        <Icon name="dots" />
        <span>More</span>
      </button>
      {at &&
        createPortal(
          <div ref={menu} className="cs-menu cs-flyout" role="menu" style={{ left: at.left, bottom: at.bottom }}>
            {items.map((i) => (
              <Link key={i.href} href={i.href} role="menuitem" className={on(i) ? "on" : undefined} onClick={close}>
                <Icon name={i.icon} /> {i.label}
                {!!i.badge && <b className={`cs-badge ${i.tone ?? ""}`}>{i.badge}</b>}
              </Link>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

export default function SideNav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname() ?? "";
  const on = (i: NavItem) => (i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`));
  const link = (i: NavItem, extra = "") => (
    <Link key={i.href} href={i.href} className={extra || undefined} aria-current={on(i) ? "page" : undefined} title={i.label}>
      <Icon name={i.icon} />
      <span>{i.label}</span>
      {!!i.badge && <b className={`cs-badge ${i.tone ?? ""}`}>{i.badge}</b>}
    </Link>
  );
  return (
    <>
      {groups.map((g) => (
        <div className="cs-navgroup" key={g.title}>
          <p className="cs-sec">{g.title}</p>
          <nav aria-label={g.title}>
            {g.items.map((i) => link(i))}
            {/* Under More: in the rail only while you are on it; always in the phone's bar. */}
            {g.more?.map((i) => link(i, on(i) ? "" : "cs-m-only"))}
            {g.more?.length ? <More items={g.more} on={on} /> : null}
            {g.ask && (
              <button type="button" className="cs-navask" title="Ask the assistant" onClick={() => askAssistant()}>
                <Icon name="sparkle" />
                <span>Ask the assistant</span>
              </button>
            )}
          </nav>
        </div>
      ))}
    </>
  );
}
