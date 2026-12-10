"use client";

import { useEffect, useState, type ReactNode } from "react";
import SideNav, { type NavGroup } from "./SideNav";
import Icon from "./Icon";

/**
 * The cosec pages' frame (0368): the dark side rail and the main column.
 * 0371: the rail folds down to its icons (and remembers it on this browser),
 * to leave more room for the tables.
 */

const KEY = "fd-cosec-rail";

export default function Frame({ groups, foot, children }: { groups: NavGroup[]; foot: ReactNode; children: ReactNode }) {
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
        <SideNav groups={groups} />
        <p className="cs-foot">{foot}</p>
      </aside>
      <main className="cs-main">{children}</main>
    </div>
  );
}
