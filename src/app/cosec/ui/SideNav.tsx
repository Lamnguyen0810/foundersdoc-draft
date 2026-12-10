"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "./Icon";

/**
 * The side rail's links (0368). The page you are on is marked with the gold
 * bar on the left (aria-current), so it is always clear where you are.
 */

export type NavItem = { href: string; label: string; icon: IconName; badge?: number; tone?: "bad" | "warn"; exact?: boolean };
export type NavGroup = { title: string; items: NavItem[] };

export default function SideNav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname() ?? "";
  const on = (i: NavItem) => (i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`));
  return (
    <>
      {groups.map((g) => (
        <div className="cs-navgroup" key={g.title}>
          <p className="cs-sec">{g.title}</p>
          <nav aria-label={g.title}>
            {g.items.map((i) => (
              <Link key={i.href} href={i.href} aria-current={on(i) ? "page" : undefined}>
                <Icon name={i.icon} />
                <span>{i.label}</span>
                {!!i.badge && <b className={`cs-badge ${i.tone ?? ""}`}>{i.badge}</b>}
              </Link>
            ))}
          </nav>
        </div>
      ))}
    </>
  );
}
