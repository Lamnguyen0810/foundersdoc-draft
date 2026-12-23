"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import SideNav, { type NavGroup } from "./SideNav";
import Icon from "./Icon";
import MeMenu, { type Me } from "./MeMenu";

/**
 * The cosec pages' frame (0368): the dark side rail and the main column.
 * 0371: the rail folds down to its icons (and remembers it on this browser),
 * to leave more room for the tables. 0383: it started folded.
 * 0389: the ESOP dashboard's look, so the two dashboards read as one product:
 * the white bar on top with the Founders Doc mark, and the black menu with a
 * picture and the words for every page. The menu starts open; it can still be
 * folded to its pictures, and that choice is remembered on this browser.
 */

/* 0389: a new key, so a browser that had the folded menu starts open like everyone else */
const KEY = "fd-cosec-menu";
export const HEAD_SLOT = "cs-headslot";

export default function Frame({ groups, foot, top, who, me, children }: { groups: NavGroup[]; foot: ReactNode; top?: ReactNode; /** two letters for the round badge on the top bar */ who?: string; /** 0434: the menu on that badge */ me?: Me; children: ReactNode }) {
  /* 0389: open, with the words, unless this browser was told to fold it */
  const [mini, setMini] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount: the saved choice lives only in this browser
      if (window.localStorage.getItem(KEY) === "mini") setMini(true);
    } catch {
      /* private window: stay open */
    }
  }, []);
  function toggle() {
    setMini((m) => {
      try {
        window.localStorage.setItem(KEY, m ? "full" : "mini");
      } catch {
        /* not saved: fine */
      }
      return !m;
    });
  }
  /* The same key the website's own toggle uses, so the choice carries across. */
  function theme() {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem("fd-theme", next);
    } catch {
      /* not saved: fine */
    }
  }
  return (
    <div className={`cs${mini ? " mini" : ""}`}>
      <header className="cs-head">
        <div className="cs-headbrand">
          <span className="cs-fd">Founders Doc</span>
          <span className="cs-vr" aria-hidden="true" />
          <b>Company secretarial</b>
        </div>
        {/* a file's search bar is put here by its own page (TopBar) */}
        <div className="cs-headslot" id={HEAD_SLOT} />
        <div className="cs-headme">
          <a href="mailto:fd.legal@foundersdoc.com?subject=Company%20secretarial%20dashboard">Help</a>
          {me ? (
            <MeMenu me={me} onTheme={theme} />
          ) : (
            who && (
              <span className="cs-headav" aria-hidden="true">
                {who}
              </span>
            )
          )}
        </div>
      </header>
      <aside className="cs-side">
        {top}
        <SideNav groups={groups} />
        <p className="cs-foot">{foot}</p>
        {/* The website's own bar is hidden on these pages (0373), so the way back, the theme and signing out live here. */}
        <div className="cs-railfoot">
          <Link href="/draft" title="Back to FD AI">
            <Icon name="back" /> <span>FD AI</span>
          </Link>
          <button type="button" className="cs-fold" onClick={toggle} aria-pressed={mini} aria-label={mini ? "Open the menu" : "Fold the menu to pictures"} title={mini ? "Open the menu" : "Fold the menu"}>
            <Icon name="panel" />
          </button>
          <button type="button" onClick={theme} title="Light or dark" aria-label="Switch between light and dark">
            <Icon name="moon" />
          </button>
          <form action="/auth/signout" method="post">
            <button type="submit" title="Sign out" aria-label="Sign out">
              <Icon name="logout" />
            </button>
          </form>
        </div>
      </aside>
      <main className="cs-main">{children}</main>
    </div>
  );
}
