import Link from "next/link";
import { redirect } from "next/navigation";
import { portfolio } from "@/lib/cosec/portfolio";
import Shell, { PageHead, TEAM_NAV } from "../ui/Shell";
import { day, relDays, statusOf } from "../ui/format";
import { teamClients } from "../ui/data";
import Who from "../ui/Who";
import CalendarAll from "./CalendarAll";
import { todaySg } from "../[slug]/file";
import "../cosec.css";

/** Coming up (0368): every client's overdue, to-confirm and next-60-days deadlines in one list. Team only. */

export const metadata = { title: "Coming up · Cosec dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function UpcomingPage() {
  const { companies, team, preview } = await teamClients("/cosec/upcoming");
  if (!team) redirect("/cosec");
  const today = todaySg();
  /* 0375: not the dashboards people keep themselves. Their deadlines are theirs. */
  const live = companies.filter((c) => !/archiv/i.test(c.status ?? "") && c.managed !== "self");
  const { upcoming } = portfolio(live, today, 60);
  const groups = [
    { key: "overdue", title: "Overdue", items: upcoming.filter((u) => u.deadline.status === "overdue") },
    { key: "check", title: "To confirm", items: upcoming.filter((u) => u.deadline.status === "check") },
    { key: "next", title: "Next 60 days", items: upcoming.filter((u) => u.deadline.status === "soon" || u.deadline.status === "later") },
  ].filter((g) => g.items.length);

  return (
    <Shell groups={[TEAM_NAV]} foot={preview ? "Preview · sample data only." : undefined}>
      <header className="cs-top">
        <div className="cs-top-t">
          <h1>Coming up</h1>
          <p className="cs-meta">
            <span>Across all {live.length} live client{live.length === 1 ? "" : "s"}</span>
          </p>
        </div>
        <div className="cs-top-r">
          <CalendarAll companies={live} today={today} />
        </div>
      </header>
      {groups.map((g) => (
        <section className="cs-box flush" key={g.key}>
          <div className="cs-box-h">
            <h3>{g.title}</h3>
            <span className="cs-note">{g.items.length}</span>
          </div>
          <div className="cs-table">
            <table>
              <thead>
                <tr>
                  <th>Due</th>
                  <th>Client</th>
                  <th>Filing</th>
                  <th className="cs-rule">Waiting on</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {g.items.map((u) => {
                  const st = statusOf(u.deadline);
                  return (
                    <tr key={`${u.company.slug}-${u.deadline.fye}-${u.deadline.kind}`} className={u.deadline.status}>
                      <td className="nowrap">
                        <b className="cs-date">{day(u.deadline.due)}</b>
                        {u.deadline.status !== "check" && <span className={`cs-sub ${u.days < 0 ? "bad" : u.days <= 30 ? "warn" : ""}`}>{relDays(u.days)}</span>}
                      </td>
                      <td>
                        <Link href={`/cosec/${u.company.slug}/deadlines`}>
                          <b>{u.company.name}</b>
                        </Link>
                      </td>
                      <td>
                        {u.deadline.title}
                        {u.deadline.note && <span className="cs-sub">{u.deadline.note}</span>}
                      </td>
                      <td className="cs-rule">
                        <Who who={u.deadline.waitingOn} team />
                      </td>
                      <td>
                        <span className={`cs-pill ${st.cls}`}>{st.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {!groups.length && (
        <section className="cs-box">
          <PageHead title="Nothing coming up" desc="No deadline is overdue, to confirm or due in the next 60 days." />
        </section>
      )}
    </Shell>
  );
}
