import Link from "next/link";
import { redirect } from "next/navigation";
import { glance, portfolio } from "@/lib/cosec/portfolio";
import Shell, { PageHead, TEAM_NAV } from "./ui/Shell";
import Icon from "./ui/Icon";
import { day, money } from "./ui/format";
import { teamClients } from "./ui/data";
import ClientsTable, { type ClientListRow } from "./ClientsTable";
import ExportAll from "./ExportAll";
import Glance from "./ui/Glance";
import { todaySg } from "./[slug]/file";
import { signupOpen } from "@/lib/cosec/load";
import "./cosec.css";

/** All cosec clients (0364; 0368: totals, search and filters). Founders Doc admins only. A client's own login goes straight to its file. */

export const metadata = { title: "Cosec clients", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Signed in, but no company file to show: say so, rather than bouncing them to the home page. */
function NoDashboard() {
  return (
    <Shell groups={[]}>
      <header className="cs-top">
        <div className="cs-top-t">
          <h1>Cosec dashboard</h1>
          <p className="cs-meta">
            <span>Your company&apos;s deadlines, officers, documents and invoices in one place</span>
          </p>
        </div>
      </header>
      <section className="cs-box">
        <div className="cs-box-h">
          <h3>No company dashboard on this account yet</h3>
        </div>
        <p className="cs-note">Founders Doc sets up your dashboard when we act as your company secretary. If we already do, ask us to add this email address to your company&apos;s dashboard.</p>
        <div className="cs-actions">
          {/* 0421: to FD Cosec's Get started, which writes the email to Founders Doc */}
          <a className="cs-btn gold" href="/fd-cosec#get-started">
            Contact Founders Doc to get started
          </a>
          <a className="cs-btn" href="/fd-consult">
            Book a consultation
          </a>
        </div>
      </section>
    </Shell>
  );
}

export default async function CosecClientsPage() {
  const { companies, team, preview } = await teamClients("/cosec");
  if (!team) {
    if (companies.length === 1) redirect(`/cosec/${companies[0].slug}`);
    if (!companies.length) {
      /* 0375: while sign-up is open, someone with no dashboard yet can make their own. */
      if (!preview && (await signupOpen())) redirect("/cosec/start");
      return <NoDashboard />;
    }
  }
  const today = todaySg();
  /* 0375: dashboards people made themselves are listed apart. Founders Doc is not their secretary, so they are not counted with the clients. */
  const ours = companies.filter((c) => c.managed !== "self");
  const selfMade = portfolio(companies.filter((c) => c.managed === "self"), today).rows;
  const live = ours.filter((c) => !/archiv/i.test(c.status ?? ""));
  const { rows, totals, bills } = portfolio(live, today);
  const archived = portfolio(ours.filter((c) => /archiv/i.test(c.status ?? "")), today).rows;
  const toRow = (r: (typeof rows)[number]): ClientListRow => ({
    slug: r.company.slug,
    name: r.company.name,
    uen: r.company.uen,
    fye: r.company.fye,
    archived: /archiv/i.test(r.company.status ?? ""),
    next: r.next ? { due: r.next.due, title: r.next.title } : undefined,
    overdue: r.overdue,
    soon: r.soon,
    check: r.check,
    officerIssues: r.officerIssues,
    openInvoices: r.openInvoices,
    overdueInvoices: r.overdueInvoices,
    outstanding: r.outstanding,
    withClient: r.withClient,
    openRequests: r.openRequests,
  });
  const list: ClientListRow[] = [...rows, ...archived].map(toRow);
  const selfRequests = selfMade.reduce((n, r) => n + r.openRequests, 0);

  const tiles = [
    { k: "Clients", big: String(totals.clients), s: archived.length ? `${archived.length} archived` : "Founders Doc is secretary", icon: "building" as const },
    { k: "Open requests", big: String(totals.openRequests), s: totals.withClient ? `${totals.withClient} item${totals.withClient === 1 ? "" : "s"} waiting on clients` : "Nothing waiting on clients", icon: "inbox" as const, tone: "" },
    { k: "Filings to act on", big: String(totals.overdue + totals.soon), s: `${totals.overdue} overdue · ${totals.soon} due in 30 days${totals.check ? ` · ${totals.check} to confirm` : ""}`, icon: "calendar" as const, tone: totals.overdue ? "bad" : totals.soon ? "warn" : "" },
    { k: "Outstanding invoices", big: money(totals.outstanding), s: totals.overdueInvoices ? `${totals.overdueInvoices} overdue` : "None overdue", icon: "receipt" as const, tone: totals.overdueInvoices ? "bad" : "" },
    /* 0411: what to invoice next */
    { k: "To bill", big: String(totals.toBill), s: totals.toBill ? `${money(totals.toBillAmount)}${totals.toBillLate ? ` · ${totals.toBillLate} late` : ""}` : "Nothing to invoice now", icon: "receipt" as const, tone: totals.toBillLate ? "bad" : totals.toBill ? "warn" : "" },
  ];

  return (
    <Shell groups={[TEAM_NAV]} foot={preview ? "Preview · sample data only." : undefined}>
      <header className="cs-top">
        <div className="cs-top-t">
          <h1>Cosec clients</h1>
          <p className="cs-meta">
            <span>Every company Founders Doc is company secretary for</span>
          </p>
        </div>
        <div className="cs-top-r">
          <ExportAll companies={live} today={today} />
          <Link className="cs-btn" href="/cosec/upcoming">
            <Icon name="calendar" /> Coming up
          </Link>
          <Link className="cs-btn gold" href="/cosec/new">
            <Icon name="plus" /> Add client
          </Link>
        </div>
      </header>

      <section className="cs-cards five">
        {tiles.map((t) => (
          <div key={t.k} className={`cs-card tile ${t.tone ?? ""}`}>
            <span className="cs-tile-ic">
              <Icon name={t.icon} />
            </span>
            <p className="k">{t.k}</p>
            <p className="big">{t.big}</p>
            <p className="s">{t.s}</p>
          </div>
        ))}
      </section>

      {/* With only a few clients the table below says it better than a chart. */}
      {(live.length >= 5 || (preview && live.length > 1)) && <Glance g={glance(live, today)} />}

      {bills.length > 0 && (
        <>
          <PageHead title="To bill" desc="Invoices to issue: each retainer from 30 days before its billing date, and completed requests with a fee. Open the client's Billing page to issue it." />
          <section className="cs-box flush">
            <div className="cs-table cs-inv">
              <table>
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>What</th>
                    <th>When</th>
                    <th className="num">Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map(({ company, bill }) => (
                    <tr key={company.slug + bill.kind + (bill.requestId ?? "")} className={bill.state === "late" ? "overdue" : ""}>
                      <td>
                        <Link href={`/cosec/${company.slug}/billing`}>
                          <b>{company.name}</b>
                        </Link>
                      </td>
                      <td>{bill.label}</td>
                      <td className="nowrap">{day(bill.date)}</td>
                      <td className="num nowrap">{bill.amount !== undefined ? money(bill.amount) : "—"}</td>
                      <td>
                        <span className={`cs-pill ${bill.state === "late" ? "bad" : "warn"}`}>{bill.state === "late" ? "Late to bill" : bill.state === "soon" ? "Bill soon" : "Work done · bill now"}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <PageHead title="Clients" desc="Sorted by the next deadline. Click a client to open its file." />
      <ClientsTable rows={list} today={today} />

      {team && selfMade.length > 0 && (
        <>
          <PageHead title={`Self sign-ups (${selfMade.length})`} desc={`Dashboards people made themselves. Founders Doc is not their company secretary unless engaged.${selfRequests ? ` ${selfRequests} open request${selfRequests === 1 ? "" : "s"} to answer.` : ""}`}>
            <Link className="cs-btn" href="/cosec/start">
              <Icon name="arrow" /> Sign-up page
            </Link>
          </PageHead>
          <ClientsTable rows={selfMade.map(toRow)} today={today} />
        </>
      )}
    </Shell>
  );
}
