import type { ReactNode } from "react";
import SideNav, { type NavGroup } from "./SideNav";

/** The cosec pages' frame (0368): the dark side rail and the main column. */

export const TEAM_NAV: NavGroup = {
  title: "FD team",
  items: [
    { href: "/cosec", label: "All clients", icon: "building", exact: true },
    { href: "/cosec/upcoming", label: "Coming up", icon: "calendar" },
    { href: "/cosec/new", label: "Add client", icon: "plus" },
  ],
};

export default function Shell({ groups, foot, children }: { groups: NavGroup[]; foot?: ReactNode; children: ReactNode }) {
  return (
    <div className="cs">
      <aside className="cs-side">
        <div className="cs-brand">FOUNDERS DOC</div>
        <p className="cs-app">Cosec dashboard</p>
        <SideNav groups={groups} />
        <p className="cs-foot">{foot ?? "Deadlines are worked out from each company's financial year end and confirmed by the team."}</p>
      </aside>
      <main className="cs-main">{children}</main>
    </div>
  );
}

export function PageHead({ title, desc, children }: { title: string; desc?: ReactNode; children?: ReactNode }) {
  return (
    <div className="cs-phead">
      <div>
        <h2>{title}</h2>
        {desc && <p>{desc}</p>}
      </div>
      {children && <div className="cs-phead-act">{children}</div>}
    </div>
  );
}
