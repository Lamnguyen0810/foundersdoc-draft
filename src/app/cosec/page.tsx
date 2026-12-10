import Link from "next/link";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { DEMO_COSEC } from "@/lib/cosec/demo";
import { deadlinesFor, invoiceStatus, nextDeadline } from "@/lib/cosec/deadlines";
import { loadCompanies } from "@/lib/cosec/load";
import type { CosecCompany } from "@/lib/cosec/types";
import { day } from "./CosecView";
import "./cosec.css";

/** All cosec clients (0364): Founders Doc admins only. A client's own login goes straight to its file. */

export const metadata = { title: "Cosec clients", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const todaySg = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);

/** Signed in, but no company file to show: say so, rather than bouncing them to the home page. */
function NoDashboard() {
  return (
    <div className="cs">
      <aside className="cs-side">
        <div className="cs-brand">FOUNDERS DOC</div>
      </aside>
      <main className="cs-main">
        <header className="cs-top">
          <div>
            <h1>Cosec dashboard</h1>
            <p className="cs-meta">Your company&apos;s deadlines, officers, documents and invoices in one place</p>
          </div>
        </header>
        <section className="cs-box">
          <h2>No company dashboard on this account yet</h2>
          <p className="cs-note">Founders Doc sets up your dashboard when we act as your company secretary. If we already do, ask us to add this email address to your company&apos;s dashboard.</p>
          <div className="cs-actions">
            <a className="cs-btn gold" href="/fd-consult">Book a consultation</a>
            <a className="cs-btn" href="/contact">Contact us</a>
          </div>
        </section>
      </main>
    </div>
  );
}

export default async function CosecClientsPage() {
  let companies: CosecCompany[] = [DEMO_COSEC];
  if (isSupabaseConfigured()) {
    const user = await getUser();
    if (!user) redirect("/login?next=/cosec");
    companies = await loadCompanies();
    if (!(await isAdmin())) {
      if (companies.length === 1) redirect(`/cosec/${companies[0].slug}`);
      if (!companies.length) return <NoDashboard />;
    }
  }
  const today = todaySg();
  return (
    <div className="cs">
      <aside className="cs-side">
        <div className="cs-brand">FOUNDERS DOC</div>
        <p className="cs-sec">Overview</p>
        <nav>
          <Link href="/cosec">All cosec clients</Link>
          <Link href="/cosec/new">+ Add client</Link>
        </nav>
        <p className="cs-foot">Deadlines worked out from each company&apos;s FYE · to be confirmed by the team.</p>
      </aside>
      <main className="cs-main">
        <header className="cs-top">
          <div>
            <h1>All cosec clients</h1>
            <p className="cs-meta">{companies.length} client{companies.length === 1 ? "" : "s"} · Founders Doc is company secretary</p>
          </div>
          <Link className="cs-btn gold cs-add" href="/cosec/new">+ Add client</Link>
        </header>
        <section className="cs-box">
          <div className="cs-table">
            <table>
              <thead><tr><th>Client</th><th>Next deadline</th><th>Invoice</th><th /></tr></thead>
              <tbody>
                {companies.map((c) => {
                  const next = nextDeadline(deadlinesFor(c, today));
                  const open = (c.data.invoices ?? []).filter((i) => invoiceStatus(i, today) !== "paid");
                  return (
                    <tr key={c.slug}>
                      <td><b>{c.name}</b><span className="cs-sub">{c.uen ? `UEN ${c.uen} · ` : ""}FYE {day(`2000-${c.fye}`).replace(/ 2000$/, "")}</span></td>
                      <td>{next ? <>{day(next.due)}<span className="cs-sub">{next.title}</span></> : "—"}</td>
                      <td>{open.length ? <span className={`cs-pill ${open.some((i) => invoiceStatus(i, today) === "overdue") ? "bad" : "warn"}`}>{open.length} open</span> : <span className="cs-pill ok">Paid</span>}</td>
                      <td className="num"><Link className="cs-btn" href={`/cosec/${c.slug}`}>Open</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
