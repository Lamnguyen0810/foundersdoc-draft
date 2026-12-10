"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { daysUntil } from "@/lib/cosec/deadlines";
import Icon from "./ui/Icon";
import { Empty } from "./ui/kit";
import { day, fyeLabel, initials, money, relDays } from "./ui/format";

/** The team's client list (0368): search, filters, one row per client that opens its file. */

export type ClientListRow = {
  slug: string;
  name: string;
  uen?: string;
  fye: string;
  archived: boolean;
  next?: { due: string; title: string };
  overdue: number;
  soon: number;
  check: number;
  officerIssues: number;
  openInvoices: number;
  overdueInvoices: number;
  outstanding: number;
  withClient: number;
  openRequests: number;
};

type Filter = "all" | "attention" | "unpaid";

export default function ClientsTable({ rows, today }: { rows: ClientListRow[]; today: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const needle = q.trim().toLowerCase();
  const needs = (r: ClientListRow) => r.overdue + r.soon + r.check + r.officerIssues > 0;
  const shown = rows.filter((r) => (!needle || `${r.name} ${r.uen ?? ""}`.toLowerCase().includes(needle)) && (filter === "all" || (filter === "attention" ? needs(r) : r.openInvoices > 0)));

  return (
    <>
      <div className="cs-toolbar">
        <label className="cs-search">
          <Icon name="search" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or UEN" aria-label="Search clients" />
        </label>
        <div className="cs-chips">
          {(
            [
              ["all", `All (${rows.length})`],
              ["attention", `Needs attention (${rows.filter(needs).length})`],
              ["unpaid", `Unpaid (${rows.filter((r) => r.openInvoices).length})`],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" className={filter === k ? "on" : undefined} onClick={() => setFilter(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <section className="cs-box flush">
        {shown.length ? (
          <div className="cs-table">
            <table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Next deadline</th>
                  <th className="cs-rule">Flags</th>
                  <th className="num">Outstanding</th>
                  <th className="act" aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const left = r.next ? daysUntil(r.next.due, today) : null;
                  return (
                    <tr key={r.slug} className={`click${r.archived ? " dim" : ""}`} onClick={() => router.push(`/cosec/${r.slug}`)}>
                      <td>
                        <span className="cs-person">
                          <span className="cs-av sm gold">{initials(r.name)}</span>
                          <span>
                            <b>{r.name}</b>
                            <span className="cs-sub">
                              {r.uen ? `UEN ${r.uen} · ` : ""}FYE {fyeLabel(r.fye)}
                              {r.archived ? " · Archived" : ""}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td>
                        {r.next ? (
                          <>
                            <b className="cs-date">{day(r.next.due)}</b> <span className={`cs-sub inline ${left! < 0 ? "bad" : left! <= 30 ? "warn" : ""}`}>{relDays(left!)}</span>
                            <span className="cs-sub">{r.next.title}</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="cs-rule">
                        <span className="cs-flags">
                          {r.overdue > 0 && <span className="cs-pill bad">{r.overdue} overdue</span>}
                          {r.soon > 0 && <span className="cs-pill warn">{r.soon} due soon</span>}
                          {r.check > 0 && <span className="cs-pill warn">{r.check} to confirm</span>}
                          {r.officerIssues > 0 && <span className="cs-pill bad">Officers</span>}
                          {r.openRequests > 0 && <span className="cs-pill mute">{r.openRequests} request{r.openRequests === 1 ? "" : "s"}</span>}
                          {r.withClient > 0 && <span className="cs-pill warn">{r.withClient} with client</span>}
                          {!needs(r) && <span className="cs-pill ok">In order</span>}
                        </span>
                      </td>
                      <td className="num nowrap">
                        {r.openInvoices ? (
                          <>
                            <b>{money(r.outstanding)}</b>
                            <span className={`cs-sub ${r.overdueInvoices ? "bad" : ""}`}>{r.overdueInvoices ? `${r.overdueInvoices} overdue` : `${r.openInvoices} open`}</span>
                          </>
                        ) : (
                          <span className="cs-sub">Paid up</span>
                        )}
                      </td>
                      <td className="act">
                        <Link className="cs-btn sm" href={`/cosec/${r.slug}`} onClick={(e) => e.stopPropagation()}>
                          Open <Icon name="arrow" size={14} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon={rows.length ? "search" : "building"} title={rows.length ? "No clients match" : "No clients yet"}>
            {rows.length ? "Try another search or filter." : (
              <>
                Add the first one from its ACRA Business Profile: <Link href="/cosec/new">Add client</Link>.
              </>
            )}
          </Empty>
        )}
      </section>
    </>
  );
}
