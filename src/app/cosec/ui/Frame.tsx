"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import SideNav, { type NavGroup } from "./SideNav";
import Icon from "./Icon";

/**
 * The cosec pages' frame (0368): the dark side rail and the main column.
 * 0371: the rail folds down to its icons (and remembers it on this browser),
 * to leave more room for the tables. 0383: it starts folded; the button at the
 * top opens it, and that choice is remembered on this browser.
 */

const KEY = "fd-cosec-rail";

export default function Frame({ groups, foot, top, children }: { groups: NavGroup[]; foot: ReactNode; top?: ReactNode; children: ReactNode }) {
  /* 0383: folded to its icons unless this browser was told to keep it open */
  const [mini, setMini] = useState(true);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount: the saved choice lives only in this browser
      if (window.localStorage.getItem(KEY) === "full") setMini(false);
    } catch {
      /* private window: stay folded */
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
      <aside className="cs-side">
        <div className="cs-railtop">
          <div className="cs-brand">{mini ? "FD" : "FOUNDERS DOC"}</div>
          <button type="button" className="cs-railbtn" onClick={toggle} aria-pressed={mini} aria-label={mini ? "Open the menu" : "Fold the menu to icons"} title={mini ? "Open the menu" : "Fold the menu"}>
            <Icon name="panel" />
          </button>
        </div>
        <p className="cs-app">Cosec dashboard</p>
        {top}
        <SideNav groups={groups} />
        <p className="cs-foot">{foot}</p>
        {/* The website's own bar is hidden on these pages (0373), so the way back, the theme and signing out live here. */}
        <div className="cs-railfoot">
          <Link href="/draft" title="Back to FD AI">
            <Icon name="back" /> <span>FD AI</span>
          </Link>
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
