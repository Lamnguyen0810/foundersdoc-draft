import type { ReactNode } from "react";
import type { Me } from "./MeMenu";
import Frame from "./Frame";
import type { NavGroup } from "./SideNav";

/** The cosec pages' frame (0368): the side menu and the main column. 0389: `who` is the badge on the top bar. */

export const TEAM_NAV: NavGroup = {
  title: "FD team",
  items: [
    { href: "/cosec", label: "All clients", icon: "building", exact: true },
    { href: "/cosec/upcoming", label: "Coming up", icon: "calendar" },
    { href: "/cosec/new", label: "Add client", icon: "plus" },
    /* 0433: who the emails go out as, and who approves them */
    { href: "/cosec/sending", label: "Sending email", icon: "inbox" },
  ],
};

export default function Shell({ groups, foot, top, who, me, children }: { groups: NavGroup[]; foot?: ReactNode; top?: ReactNode; who?: string; me?: Me; children: ReactNode }) {
  return (
    <Frame groups={groups} top={top} who={who} me={me} foot={foot ?? "Deadlines are worked out from each company's financial year end and confirmed by the team."}>
      {children}
    </Frame>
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
