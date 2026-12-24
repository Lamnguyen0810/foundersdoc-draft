import type { ReactNode } from "react";
import { deadlinesFor, invoiceStatus } from "@/lib/cosec/deadlines";
import { officerChecks } from "@/lib/cosec/checks";
import { openRequests } from "@/lib/cosec/requests";
import { clientRow } from "@/lib/cosec/portfolio";
import { loadCompanies } from "@/lib/cosec/load";
import { demoClients } from "@/lib/cosec/demo-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import Shell, { TEAM_NAV } from "../ui/Shell";
import type { NavGroup } from "../ui/SideNav";
import { FileProvider } from "../ui/kit";
import { DownloadsProvider } from "../ui/Preview";
import TopBar, { type SwitchClient } from "../ui/TopBar";
import Assistant from "../ui/Assistant";
import RailClient from "../ui/RailClient";
import { fyeLabel } from "../ui/format";
import { clientFile } from "./file";
import { after } from "next/server";
import { recordVisit } from "@/lib/cosec/visits-server";
import type { Me } from "../ui/MeMenu";
import "../cosec.css";

/**
 * A cosec client's file (0364), one page per part since 0368: Overview,
 * Deadlines, People, Documents, Billing, History and (team) Settings. The
 * side rail marks the page you are on; each page carries its own actions.
 */

export const dynamic = "force-dynamic";

export default async function ClientLayout({ params, children }: { params: Promise<{ slug: string }>; children: ReactNode }) {
  const { slug } = await params;
  const { company: c, team, edit, self, preview, today, actor, email, signedInAt } = await clientFile(slug);
  /* 0434: note when a client's own login opens its dashboard (after the page is sent, so it never slows it) */
  if (!team && !self && !preview) after(() => recordVisit(c.slug, email, signedInAt));
  const base = `/cosec/${c.slug}`;
  const d = deadlinesFor(c, today);
  const late = d.filter((x) => x.status === "overdue").length;
  /* 0394: "to confirm" counts for the team (and a self-kept file) only */
  const soon = d.filter((x) => x.status === "soon" || (x.status === "check" && (team || self))).length;
  const officerIssues = officerChecks(c).filter((x) => x.ok === false).length;
  const open = (c.data.invoices ?? []).filter((i) => invoiceStatus(i, today) !== "paid");
  const lateInv = open.some((i) => invoiceStatus(i, today) === "overdue");

  /* 0389: three short groups with a picture and the words for every page, as the ESOP dashboard's menu has.
     History and Settings are in the menu itself now that it is open; nothing sits under "More". */
  const client: NavGroup[] = [
    {
      title: team ? "This client" : "Your company",
      items: [
        { href: base, label: "Overview", icon: "home", exact: true },
        { href: `${base}/deadlines`, label: "Deadlines", icon: "calendar", badge: late || soon, tone: late ? "bad" : "warn" },
        { href: `${base}/requests`, label: "Requests", icon: "inbox", badge: openRequests(c).length, tone: "warn" },
      ],
    },
    {
      title: "Records",
      items: [
        { href: `${base}/people`, label: "People and shares", icon: "users", badge: officerIssues, tone: "bad" },
        { href: `${base}/registers`, label: "Registers", icon: "book" },
        { href: `${base}/documents`, label: "Documents", icon: "folder" },
        /* 0412: the locked KYC section, the team's only */
        ...(team ? [{ href: `${base}/kyc`, label: "KYC (locked)", icon: "lock" as const }] : []),
        /* 0424: papers filled in from the file, the team's only */
        ...(team ? [{ href: `${base}/generate`, label: "Generate document", icon: "file" as const }] : []),
      ],
    },
    {
      title: "Account",
      items: [
        /* 0375: a dashboard its owner keeps has no Founders Doc mailbox, and no billing until we invoice them. */
        ...(self && !team ? [] : [{ href: `${base}/emails`, label: "Emails", icon: "mail" as const }]),
        ...(self && !team && !(c.data.invoices ?? []).length ? [] : [{ href: `${base}/billing`, label: "Billing", icon: "receipt" as const, badge: open.length, tone: (lateInv ? "bad" : "warn") as "bad" | "warn" }]),
        { href: `${base}/history`, label: "History", icon: "clock" },
        ...(edit ? [{ href: `${base}/settings`, label: "Settings", icon: "settings" as const }] : []),
      ],
    },
  ];

  /* The team's switcher: every live client, with how many things need attention there. */
  const all = !team ? [] : !isSupabaseConfigured() ? demoClients() : preview ? [c] : await loadCompanies();
  const clients: SwitchClient[] = all
    .filter((x) => !/archiv/i.test(x.status ?? "") || x.slug === c.slug)
    .map((x) => {
      const r = clientRow(x, today);
      return { slug: x.slug, name: x.name, uen: x.uen, badge: r.overdue + r.soon + r.check + r.overdueInvoices };
    });

  /* 0434: the menu on the round badge at the top right */
  const initials = team ? "FD" : actor.slice(0, 2).toUpperCase() || "C";
  const me: Me = team
    ? {
        initials,
        title: "Founders Doc team",
        sub: email,
        links: [
          { label: "All clients", href: "/cosec", icon: "building" },
          { label: "Coming up", href: "/cosec/upcoming", icon: "calendar" },
          { label: "This client's settings", href: `${base}/settings`, icon: "settings" },
          { label: "Sending email", href: "/cosec/sending", icon: "inbox" },
        ],
        assistant: true,
      }
    : {
        initials,
        title: c.name,
        sub: email ?? (self ? "Your dashboard" : "Client login"),
        links: [
          { label: "Overview", href: base, icon: "home" },
          { label: "Deadlines and filings", href: `${base}/deadlines`, icon: "calendar" },
          { label: "Send us a request", href: `${base}/requests`, icon: "inbox" },
          { label: "Registers", href: `${base}/registers`, icon: "book" },
        ],
        assistant: true,
      };

  return (
    <Shell me={me} who={team ? "FD" : actor.slice(0, 2).toUpperCase() || "C"} groups={team ? [...client, TEAM_NAV] : client} foot={preview ? "Preview · sample data only." : self ? "The dates are worked out from your financial year end. Founders Doc has not reviewed this dashboard and does not file for you unless engaged." : undefined} top={team ? <RailClient current={{ slug: c.slug, name: c.name }} clients={clients} sub={`FYE ${fyeLabel(c.fye)}`} /> : undefined}>
      <FileProvider company={c} team={team} edit={edit} self={self} preview={preview} today={today} actor={actor}>
        <DownloadsProvider slug={c.slug} client={!team && !self}>
        <TopBar clients={clients} />
        <header className="cs-top">
          <div className="cs-top-t">
            <h1>{c.name}</h1>
            <p className="cs-meta">
              {c.uen && <span>UEN {c.uen}</span>}
              <span>FYE {fyeLabel(c.fye)}</span>
              {c.tag && <span>{c.tag}</span>}
            </p>
          </div>
          <div className="cs-top-r">
            {self && <span className="cs-pill mute">Self sign-up</span>}
            {c.status && <span className={`cs-pill ${/archiv|struck|ceased/i.test(c.status) ? "mute" : "ok"}`}>{c.status}</span>}
            <span className="cs-view">{preview && !self ? "Preview" : team ? "FD team view" : self ? "Your dashboard" : "Client view"}</span>
          </div>
        </header>
        {children}
        <Assistant />
        </DownloadsProvider>
      </FileProvider>
    </Shell>
  );
}
