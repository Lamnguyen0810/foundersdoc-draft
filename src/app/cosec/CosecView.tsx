import Link from "next/link";
import { deadlinesFor, invoiceStatus, nextDeadline, type Deadline } from "@/lib/cosec/deadlines";
import type { CosecCompany } from "@/lib/cosec/types";
import TeamActions from "./TeamActions";

/**
 * One cosec client's file (0364), in the cosec mock-up's design (0326):
 * the company, its deadlines worked out from the FYE, its people, documents
 * and billing. Read-only in this first version; the team keeps it up to date
 * in the database (supabase/157_cosec_dashboard.sql).
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const day = (iso?: string) => {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return d ? `${d} ${MONTHS[m - 1]} ${y}` : `${MONTHS[m - 1]} ${y}`;
};
const fyeLabel = (mmdd: string) => {
  const [m, d] = mmdd.split("-").map(Number);
  return `${d} ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1]}`;
};
const money = (n: number, cur = "SGD") => `${cur === "SGD" ? "S$" : `${cur} `}${n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const initials = (name: string) =>
  name
    .replace(/\b(Pte|Ltd|Private|Limited)\.?/gi, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

const STATUS: Record<Deadline["status"], { label: string; cls: string }> = {
  done: { label: "Done", cls: "ok" },
  check: { label: "To confirm", cls: "warn" },
  overdue: { label: "Overdue", cls: "bad" },
  soon: { label: "Next 30 days", cls: "warn" },
  later: { label: "Later", cls: "mute" },
};

export default function CosecView({ company: c, today, team, preview = false }: { company: CosecCompany; today: string; team: boolean; preview?: boolean }) {
  const deadlines = deadlinesFor(c, today);
  const next = nextDeadline(deadlines);
  const shown = deadlines.filter((d) => d.status !== "later" || d.due <= nextYear(today));
  const invoices = c.data.invoices ?? [];
  const unpaid = invoices.filter((i) => invoiceStatus(i, today) !== "paid");
  const docs = c.data.documents ?? [];
  const folders = Array.from(new Set(docs.map((d) => d.folder)));
  const people = c.data.people ?? [];
  const holders = c.data.shareholders ?? [];
  /* The most recent filing, by the date it was done. */
  const lastDone = deadlines.filter((d) => d.done).sort((a, b) => (a.done ?? "").localeCompare(b.done ?? "")).pop();

  return (
    <div className="cs">
      <aside className="cs-side">
        <div className="cs-brand">FOUNDERS DOC</div>
        <p className="cs-sec">This client</p>
        <nav>
          <a href="#overview">Overview</a>
          <a href="#deadlines">Deadlines and filings</a>
          <a href="#people">People and shares</a>
          <a href="#documents">Documents</a>
          <a href="#billing">Billing</a>
          <a href="#history">History</a>
        </nav>
        {team && (
          <>
            <p className="cs-sec">FD team</p>
            <nav>
              <Link href="/cosec">All cosec clients</Link>
              <Link href="/cosec/new">+ Add client</Link>
            </nav>
          </>
        )}
        <p className="cs-foot">{preview ? "Preview · sample data only." : "Deadlines worked out from the FYE · to be confirmed by the team."}</p>
      </aside>

      <main className="cs-main">
        <header className="cs-top" id="overview">
          <div className="cs-av">{initials(c.name)}</div>
          <div>
            <h1>{c.name}</h1>
            <p className="cs-meta">
              {c.uen && <>UEN {c.uen} · </>}FYE {fyeLabel(c.fye)}
              {c.tag && <> · {c.tag}</>}
              {c.status && <> · <span className="cs-pill ok">{c.status}</span></>}
            </p>
          </div>
          <span className="cs-view">{team ? "FD team view" : "Client view"}</span>
        </header>

        <section className="cs-cards">
          <div className={`cs-card dark`}>
            <p className="k">Next deadline</p>
            <p className="big">{next ? day(next.due) : "None"}</p>
            <p className="s">{next?.title ?? "All filings done"}</p>
          </div>
          <div className="cs-card">
            <p className="k">Last filed</p>
            <p className="big">{lastDone ? day(lastDone.done) : "—"}</p>
            <p className="s">{lastDone?.title ?? "Nothing filed yet"}</p>
          </div>
          <div className="cs-card">
            <p className="k">Invoices</p>
            <p className="big">{unpaid.length ? (unpaid.some((i) => invoiceStatus(i, today) === "overdue") ? `${unpaid.length} overdue` : `${unpaid.length} open`) : "All paid"}</p>
            <p className="s">{unpaid[0] ? `${unpaid[0].number} · ${money(unpaid[0].amount, unpaid[0].currency)} · due ${day(unpaid[0].due)}` : `${invoices.length} invoice${invoices.length === 1 ? "" : "s"}`}</p>
          </div>
          <div className="cs-card">
            <p className="k">Retainer</p>
            <p className="big">{c.data.retainer?.period ?? "—"}</p>
            <p className="s">{c.data.retainer?.renews ? `Renews ${day(c.data.retainer.renews)}` : "Renewal date to confirm"}</p>
          </div>
        </section>

        {team && <TeamActions company={c} open={deadlines.filter((d) => d.status !== "done" && d.due <= nextYear(today))} preview={preview} />}

        <section className="cs-box">
          <h2>Company</h2>
          <dl className="cs-dl">
            <div><dt>Company type</dt><dd>{c.companyType ?? "—"}</dd></div>
            <div><dt>Incorporated</dt><dd>{day(c.incorporated)}</dd></div>
            <div><dt>Registered office</dt><dd>{c.registeredOffice ?? "—"}</dd></div>
            <div><dt>Financial year end</dt><dd>{fyeLabel(c.fye)}</dd></div>
            {c.data.shares && (
              <div>
                <dt>Share capital</dt>
                <dd>
                  {c.data.shares.issued.toLocaleString("en-SG")} {c.data.shares.class ?? "ordinary"} shares
                  {c.data.shares.amount !== undefined && <> · {money(c.data.shares.amount, c.data.shares.currency)} issued and paid up</>}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section className="cs-box" id="deadlines">
          <h2>Deadlines and filings</h2>
          <p className="cs-note">Worked out from the financial year end: AGM within 6 months, annual return within 7 months (Companies Act); ECI within 3 months and Form C-S / C by 30 Nov (IRAS).</p>
          <div className="cs-table">
            <table>
              <thead>
                <tr><th>Due</th><th>What</th><th className="cs-rule">Rule</th><th>Status</th></tr>
              </thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={`${d.fye}-${d.kind}`} className={d.status}>
                    <td className="nowrap">{day(d.due)}</td>
                    <td>{d.title}{d.done && <span className="cs-sub">Done {day(d.done)}</span>}{d.note && <span className="cs-sub">{d.note}</span>}</td>
                    <td className="cs-rule">{d.rule}</td>
                    <td><span className={`cs-pill ${STATUS[d.status].cls}`}>{STATUS[d.status].label}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="cs-box" id="people">
          <h2>People and shares</h2>
          <div className="cs-two">
            <div>
              <h3>Officers</h3>
              <ul className="cs-list">
                {people.map((p) => (
                  <li key={`${p.role}-${p.name}`}>
                    <span className="cs-av sm">{initials(p.name)}</span>
                    <span><b>{p.name}</b><span className="cs-sub">{p.role}{p.appointed && <> · since {day(p.appointed)}</>}</span></span>
                  </li>
                ))}
                {!people.length && <li className="cs-empty">No officers yet.</li>}
              </ul>
            </div>
            <div>
              <h3>Shareholders</h3>
              <ul className="cs-list">
                {holders.map((h) => (
                  <li key={h.name}>
                    <span className="cs-av sm">{initials(h.name)}</span>
                    <span><b>{h.name}</b><span className="cs-sub">{h.shares.toLocaleString("en-SG")} {h.class?.toLowerCase() ?? "ordinary"} shares</span></span>
                  </li>
                ))}
                {!holders.length && <li className="cs-empty">No shareholders yet.</li>}
              </ul>
            </div>
          </div>
        </section>

        <section className="cs-box" id="documents">
          <h2>Documents</h2>
          {folders.map((f) => (
            <div key={f} className="cs-folder">
              <h3>{f}</h3>
              <ul className="cs-docs">
                {docs.filter((d) => d.folder === f).map((d) => (
                  <li key={d.title}>
                    <span className="cs-doc-ic" aria-hidden>📄</span>
                    <span className="cs-doc-t">{d.href ? <a href={d.href} target="_blank" rel="noreferrer">{d.title}</a> : d.title}</span>
                    {d.signed && <span className="cs-pill ok">Signed</span>}
                    <span className="cs-doc-d">{day(d.date)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!docs.length && <p className="cs-empty">No documents yet.</p>}
        </section>

        <section className="cs-box" id="billing">
          <h2>Billing</h2>
          <div className="cs-table">
            <table>
              <thead>
                <tr><th>Invoice</th><th>What</th><th>Issued</th><th>Due</th><th className="num">Amount</th><th>Status</th></tr>
              </thead>
              <tbody>
                {invoices.map((i) => {
                  const st = invoiceStatus(i, today);
                  return (
                    <tr key={i.number}>
                      <td className="nowrap"><b>{i.number}</b></td>
                      <td>{i.description}</td>
                      <td className="nowrap">{day(i.issued)}</td>
                      <td className="nowrap">{day(i.due)}</td>
                      <td className="num nowrap">{money(i.amount, i.currency)}</td>
                      <td><span className={`cs-pill ${st === "paid" ? "ok" : st === "overdue" ? "bad" : "warn"}`}>{st === "paid" ? `Paid ${day(i.paid)}` : st === "overdue" ? "Overdue" : "Due"}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {c.data.retainer?.covers?.length ? <p className="cs-note">Retainer {c.data.retainer.period} covers: {c.data.retainer.covers.join(" · ")}. Disbursements and ad hoc matters are charged separately.</p> : null}
        </section>

        <section className="cs-box" id="history">
          <h2>History</h2>
          <ol className="cs-hist">
            {[...(c.data.history ?? [])].sort((a, b) => b.date.localeCompare(a.date)).map((e) => (
              <li key={`${e.date}-${e.text}`}><span className="cs-hist-d">{day(e.date)}</span>{e.text}</li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}

function nextYear(today: string) {
  return `${Number(today.slice(0, 4)) + 2}${today.slice(4)}`;
}
