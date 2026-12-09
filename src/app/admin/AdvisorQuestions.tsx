"use client";

import { Fragment } from "react";
import { ADVISOR_QUESTIONNAIRE } from "@/lib/advisor/data/questionnaire";
import { MASTER_VERSION, supplementary } from "@/lib/advisor/data/master";
import { ALL_QUESTIONS, defaultsBy, LEVELS, levelsOf, showIf, type Condition, type Question } from "@/lib/advisor/questions";

/**
 * The advisor agreement's questions, as the user meets them — read-only, as
 * the IP assignment agreement's are.
 *
 * The FD Lite Typeform's two pathways (the Company's and the Advisor's) on
 * the FD Lite menu's three levels. Where the usual answer depends on the
 * user's side, both are shown, and so is the level at which each question is
 * asked. Below, the wording that is not in the FD Lite master (for FD review).
 */

const TYPE_LABEL: Record<string, string> = {
  single_choice: "Choice",
  multi_choice: "Several choices",
  free_text: "Typed answer",
  free_text_list: "Typed list",
  scale: "Slider",
};

/** What each answer does to the contract. */
const SHAPES: Record<string, string> = {
  AA0: "Which questions are asked and which clauses go in: Basic (role, cash pay, termination, confidentiality), Standard (+ commitment, no conflicts, IP and indemnity, return of information, warranties, liability, third-party rights, ESOP options), Complex (+ shares, Schedule 1 share terms, Board seat, performance, non-disparagement, promotional rights)",
  AA1: "The side's usual answers below; the Company's box is filled from the company profile when the user is the Company",
  AA2: "Table A item (2)(a): the master's Options A–D (project, consultant, key advisory, board advisory)",
  AA2a: "Table A item (2)(a), key advisory: the area of guidance (own wording)",
  AA3: "Table A item (2): Scope of Services (own wording)",
  AA3a: "Table A item (1): Commencement Date (blank: the date of this Agreement)",
  AA4: "Table A item (2)(b): entitled / not entitled to sub-contract (Basic: not entitled)",
  AA5: "Table A item (2)(c): appointed to the board; key or board advisory no longer says the Advisor is not a director",
  AA6: "Table A item (3): Time Commitment, Options A–D; Clause Commitment", AA6a: "The time in Table A item (3)",
  AA7: "No Conflicts: the master's consent wording, a prohibition, or free to advise competitors (FD wording)",
  AA8: "Conflict of Interest (FD wording)", AA9: "Other Commitments: with the Board's consent, or none (FD wording)",
  AA10: "Failure to Contribute: the Board, an independent third party or good-faith discussion decides (FD wording)",
  AA15: "Standard: cash, or cash and ESOP options (Schedule 1, Share Option Plan)", AA16: "Complex: cash, cash and options, or cash and shares (Schedule 1)",
  AA17: "Table A item (4)(a): the master's Option A (milestones) or B/C (fee and invoices); on completion (FD wording)",
  AA17a: "The fee in Table A item (4)", AA17b: "Invoices each month, or each quarter (March, June, September and December)", AA17c: "Days to pay after a milestone",
  AA18: "Costs & Expenses: the Advisor bears them, or the Company does (pre-agreed, on receipts, or capped)", AA18a: "The monthly expenses cap",
  AA19: "Schedule 1: number of Advisor Shares / options", AA20: "Schedule 1: Time Period / Milestone", AA20a: "Vesting period", AA20b: "Monthly, quarterly or annual instalments",
  AA20c: "Schedule 1 milestones (own wording)", AA21: "Schedule 1: Aggregate Exercise Price",
  AA22: "Schedule 1: issued as they vest, or upfront with Unvested Shares bought back for S$1", AA23: "Schedule 1: Share Option Plan, or Transferred Shares (stamp duty)",
  AA24: "Schedule 1: Personal / No Disposal, Right of First Refusal, Notice of Transfer, or none", AA25: "Schedule 1: Re-designation", AA26: "Schedule 1: Call Option at fair market value",
  AA27: "Repurchase Option (b): keep, buy back or forfeit (S$1)", AA27a: "Repurchase Option (b) price", AA28: "Repurchase Option (a) price, or none",
  AA28a: "Agreed buyback price", AA28b: "Discount to fair market value",
  AA11: "Clause IP Rights (the master's Options A–D) and Grant of Licence (which way); Complex + Company owns: assignment, vesting of IP, moral rights (FD wording)",
  AA12: "Company's Right to Disclose, or no promotional use without consent (FD wording)", AA13: "Investor Rights (FD wording)",
  AA14: "Clause Termination of Agreement: the master's Options A (fixed term), B (breach) or C (notice); Table A item (5); Duration for a fixed term",
  AA14a: "Weeks' notice in Table A item (5)", AA14b: "The term in months", AA14c: "Renewable by mutual agreement in writing, or not",
};

function listText(v: readonly unknown[] | undefined): string {
  return (v ?? []).map(String).join(", ").replace(/, ([^,]*)$/, " or $1");
}

function when(c: Condition | undefined): string {
  if (!c) return "Always";
  if ("all" in c) return c.all.map(when).join(", and ");
  if ("any" in c) return c.any.map(when).join(", or ");
  if ("eq" in c) return `${c.q} is ${String(c.eq)}`;
  if ("in" in c) return `${c.q} is ${listText(c.in)}`;
  if ("not_in" in c) return `${c.q} is not ${listText(c.not_in)}`;
  if ("has" in c) return `${c.q} includes ${String(c.has)}`;
  if ("lacks" in c) return `${c.q} is not ${String(c.lacks)}`;
  return "—";
}

function defaultText(q: Question): string {
  const by = defaultsBy(q.id);
  if (by) {
    const label = (x: unknown) => (q.options.find((o) => o.value === x)?.label ?? String(x)).split(" – ")[0];
    return Object.entries(by.map).map(([k, v]) => `${k.charAt(0).toUpperCase() + k.slice(1)}: ${label(v)}`).join(" · ");
  }
  const d = q.defaultValue;
  if (d === undefined || d === null) return "—";
  const label = (x: string) => (q.options.find((o) => o.value === x)?.label ?? x).split(" – ")[0];
  return Array.isArray(d) ? d.map((x) => label(String(x))).join(", ") : label(String(d));
}

const LEVEL_NAME: Record<string, string> = { basic: "Basic", standard: "Standard", complex: "Complex" };

/** At which levels a question is asked, and what the others set. */
function levelText(q: Question): string {
  const { asked, fixed } = levelsOf(q.id);
  if (asked.length === LEVELS.length) return "All levels";
  const label = (x: unknown) => (x === "" ? "blank" : (q.options.find((o) => o.value === x)?.label ?? String(x)).split(" – ")[0]);
  const others = LEVELS.filter((l) => !asked.includes(l)).map((l) => `${LEVEL_NAME[l]}: ${l in fixed ? label(fixed[l]) : "usual answer"}`);
  return `${asked.map((l) => LEVEL_NAME[l]).join(", ")} · not asked at ${others.join("; ")}`;
}

type Row = { kind: "q"; q: Question } | { kind: "parties" };

export default function AdvisorQuestions() {
  const rows: Row[] = [];
  for (const q of ALL_QUESTIONS) {
    rows.push({ kind: "q", q });
    if (q.id === "AA2") rows.splice(rows.length - 1, 0, { kind: "parties" });
  }
  const sections: { name: string; rows: Row[] }[] = [];
  for (const r of rows) {
    const name = r.kind === "q" ? r.q.section : "The role";
    const last = sections[sections.length - 1];
    if (last && last.name === name) last.rows.push(r);
    else sections.push({ name, rows: [r] });
  }
  let n = 0;

  return (
    <>
      <div className="questions-status">
        <span className="badge green">
          {`Live — questionnaire v${ADVISOR_QUESTIONNAIRE.version} · wording ${MASTER_VERSION} · company or advisor, Basic / Standard / Complex, Singapore law`}
        </span>
        <span style={{ color: "var(--muted)", fontSize: 12 }}>
          Read-only. The FD Lite Typeform&rsquo;s two pathways — the company&rsquo;s and the advisor&rsquo;s — on the FD Lite menu. The user
          first picks a level (AA0): Basic and Standard are for an advisor paid in cash (Standard can add options under the ESOP); Complex
          adds shares or options with the share terms. A question not asked at a level takes its usual answer or the one shown.
        </span>
      </div>
      <div className="table-wrap">
        <table style={{ minWidth: 1080 }}>
          <thead>
            <tr>
              <th style={{ width: 54 }}>#</th>
              <th>Question</th>
              <th>ID</th>
              <th>Type</th>
              <th>Asked when</th>
              <th>Default</th>
              <th>What it changes in the contract</th>
            </tr>
          </thead>
          <tbody>
            {sections.map((sec) => {
              n += 1;
              const stepNo = n;
              return (
                <Fragment key={sec.name}>
                  <tr className="step-row">
                    <td>{stepNo}</td>
                    <td colSpan={6}>
                      <div className="step-title"><strong>{sec.name}</strong></div>
                    </td>
                  </tr>
                  {sec.rows.map((r, i) =>
                    r.kind === "q" ? (
                      <tr key={r.q.id}>
                        <td className="sub-no">{stepNo}.{i + 1}</td>
                        <td>
                          <div className="filename" style={{ gap: 6, alignItems: "flex-start", flexDirection: "column" }}>
                            <span>{r.q.text}</span>
                            {r.q.help && <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 11 }}>{r.q.help}</span>}
                          </div>
                        </td>
                        <td><code style={{ fontSize: 11 }}>{r.q.id}</code></td>
                        <td>
                          <span className="pill">{TYPE_LABEL[r.q.type] ?? r.q.type}</span>
                          {r.q.options.length > 0 && (
                            <span style={{ marginLeft: 6, color: "var(--muted)", fontSize: 10.5 }}>
                              {r.q.options.length} option{r.q.options.length === 1 ? "" : "s"}
                            </span>
                          )}
                          {r.q.options.some((o) => o.exclusive) && <span style={{ marginLeft: 6, color: "var(--muted)", fontSize: 10.5 }}>· “None” stands alone</span>}
                          {!r.q.required && <span className="badge gray" style={{ marginLeft: 6 }}>Optional</span>}
                        </td>
                        <td style={{ fontSize: 12 }}>
                          {when(showIf(r.q.id))}
                          <div style={{ color: "var(--muted)", fontSize: 11, marginTop: 4 }}>{levelText(r.q)}</div>
                        </td>
                        <td style={{ fontSize: 12 }}>{defaultText(r.q)}</td>
                        <td style={{ fontSize: 12 }}>{SHAPES[r.q.id] ?? "—"}</td>
                      </tr>
                    ) : (
                      <tr key={r.kind}>
                        <td className="sub-no">{stepNo}.{i + 1}</td>
                        <td>
                          <div className="filename" style={{ gap: 6, alignItems: "flex-start", flexDirection: "column" }}>
                            <span>Who are the Company and the Advisor?</span>
                            <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 11 }}>
                              Each party — the Company, and the Advisor as an individual or a company — name*, registration or ID number, place of incorporation, address, email, and for a company who signs. The Company&rsquo;s box is filled from the company profile when the user is the Company.
                            </span>
                          </div>
                        </td>
                        <td><code style={{ fontSize: 11 }}>parties</code></td>
                        <td><span className="pill">Party boxes</span></td>
                        <td style={{ fontSize: 12 }}>Always</td>
                        <td style={{ fontSize: 12 }}>—</td>
                        <td style={{ fontSize: 12 }}>Parties, Notices, the signing page — anything blank is [●]</td>
                      </tr>
                    ),
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="questions-status" style={{ marginTop: 16, flexDirection: "column", alignItems: "flex-start" }}>
        <span className="badge gray">FD supplementary — for FD review</span>
        <span style={{ color: "var(--muted)", fontSize: 12 }}>
          Not in the FD Lite master (010425): Founders Doc&rsquo;s own wording from its advisor agreement precedents (Veridian v8, Zenith), used
          where the menu needs a term the master does not have.
        </span>
        <ul style={{ fontSize: 12, margin: "6px 0 0 18px" }}>
          {supplementary().map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
    </>
  );
}
