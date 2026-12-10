import type { ReactNode } from "react";
import Link from "next/link";
import { deadlinesFor, invoiceStatus } from "@/lib/cosec/deadlines";
import { officerChecks } from "@/lib/cosec/checks";
import { openRequests } from "@/lib/cosec/requests";
import Shell, { TEAM_NAV } from "../ui/Shell";
import type { NavGroup } from "../ui/SideNav";
import { FileProvider } from "../ui/kit";
import Icon from "../ui/Icon";
import { fyeLabel, initials } from "../ui/format";
import { clientFile } from "./file";
import "../cosec.css";

/**
 * A cosec client's file (0364), one page per part since 0368: Overview,
 * Deadlines, People, Documents, Billing, History and (team) Settings. The
 * side rail marks the page you are on; each page carries its own actions.
 */

export const dynamic = "force-dynamic";

export default async function ClientLayout({ params, children }: { params: Promise<{ slug: string }>; children: ReactNode }) {
  const { slug } = await params;
  const { company: c, team, preview, today } = await clientFile(slug);
  const base = `/cosec/${c.slug}`;
  const d = deadlinesFor(c, today);
  const late = d.filter((x) => x.status === "overdue").length;
  const soon = d.filter((x) => x.status === "soon" || x.status === "check").length;
  const officerIssues = officerChecks(c).filter((x) => x.ok === false).length;
  const open = (c.data.invoices ?? []).filter((i) => invoiceStatus(i, today) !== "paid");
  const lateInv = open.some((i) => invoiceStatus(i, today) === "overdue");

  const client: NavGroup = {
    title: team ? "This client" : "Your company",
    items: [
      { href: base, label: "Overview", icon: "home", exact: true },
      { href: `${base}/deadlines`, label: "Deadlines and filings", icon: "calendar", badge: late || soon, tone: late ? "bad" : "warn" },
      { href: `${base}/requests`, label: "Requests", icon: "inbox", badge: openRequests(c).length, tone: "warn" },
      { href: `${base}/people`, label: "People and shares", icon: "users", badge: officerIssues, tone: "bad" },
      { href: `${base}/registers`, label: "Registers", icon: "book" },
      { href: `${base}/documents`, label: "Documents", icon: "folder" },
      { href: `${base}/billing`, label: "Billing", icon: "receipt", badge: open.length, tone: lateInv ? "bad" : "warn" },
      { href: `${base}/history`, label: "History", icon: "clock" },
      ...(team ? [{ href: `${base}/settings`, label: "Settings", icon: "settings" as const }] : []),
    ],
  };

  return (
    <Shell groups={team ? [client, TEAM_NAV] : [client]} foot={preview ? "Preview · sample data only." : undefined}>
      <FileProvider company={c} team={team} preview={preview} today={today}>
        {team && (
          <Link className="cs-crumb" href="/cosec">
            <Icon name="back" size={14} /> All clients
          </Link>
        )}
        <header className="cs-top">
          <div className="cs-av">{initials(c.name)}</div>
          <div className="cs-top-t">
            <h1>{c.name}</h1>
            <p className="cs-meta">
              {c.uen && <span>UEN {c.uen}</span>}
              <span>FYE {fyeLabel(c.fye)}</span>
              {c.tag && <span>{c.tag}</span>}
            </p>
          </div>
          <div className="cs-top-r">
            {c.status && <span className={`cs-pill ${/archiv|struck|ceased/i.test(c.status) ? "mute" : "ok"}`}>{c.status}</span>}
            <span className="cs-view">{preview ? "Preview" : team ? "FD team view" : "Client view"}</span>
          </div>
        </header>
        {children}
      </FileProvider>
    </Shell>
  );
}
