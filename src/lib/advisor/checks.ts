/**
 * What the back end can spot by rule. Every flag is for the lawyer who
 * reviews the agreement before it is signed and is listed beside the draft,
 * never written in it. A red flag stops the draft: the answers are saved,
 * the credit is refunded and the firm follows up.
 */

import { readAnswers } from "./assemble";
import { applyDefaults, problemWith, questionsFor } from "./questions";
import type { Answers, Flag, Party } from "./types";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export const FLAG_TITLES: Record<string, string> = {
  AA1: "Shares or options: approvals",
  AA2: "The advisor joins the board",
  AA3: "Shares issued upfront",
  AA4: "Shares transferred by a shareholder",
  AA5: "The advisor keeps the IP",
  AA6: "IP not covered (Basic)",
  AA7: "The advisor may advise competitors",
  AA8: "Founders Doc's additional wording",
  AA9: "Same party on both sides",
  AA10: "Answer that cannot be used",
  AA11: "Valuing the shares",
  AA12: "Options under your ESOP",
  AA21: "Your own wording",
};

export function titleFor(f: Flag): string {
  return f.title ?? FLAG_TITLES[f.scenario] ?? "Worth checking";
}

export function ruleChecks(answersIn: Answers, company: Party, advisor: Party): { flags: Flag[] } {
  const a = applyDefaults(answersIn);
  const r = readAnswers(a);
  const flags: Flag[] = [];

  if (r.equity) {
    flags.push({
      level: "yellow",
      scenario: "AA1",
      reason: `Issuing ${r.optionsPay ? "options (and the shares on their exercise)" : "shares"} to the advisor needs the company's approvals: a Board resolution and, unless the directors already have a general mandate, shareholders' approval under section 161 of the Companies Act 1967, then the ACRA filing on allotment. Check the constitution and any shareholders' agreement for pre-emption rights, and that the advisor takes tax advice: ${r.optionsPay ? "any gain is usually taxable when the options are exercised" : "the shares are usually taxable when they vest"}.`,
      field: r.complex ? "AA16" : "AA15",
    });
  }
  if (r.equity && r.esop) {
    flags.push({
      level: "green",
      scenario: "AA12",
      reason: "The options are granted under the company's ESOP, whose rules prevail where they differ from this agreement. Check the ESOP allows advisors (not only employees) and has room in its pool.",
      field: r.complex ? "AA23" : "AA15",
    });
  }
  if (r.boardSeat) {
    flags.push({
      level: "yellow",
      scenario: "AA2",
      reason: "The advisor will also be a director, with the statutory and fiduciary duties that come with it. The appointment is made under the constitution (usually by a Board or shareholders' resolution), the advisor signs a consent to act, and the company notifies ACRA within 14 days.",
      field: "AA5",
    });
  }
  if (r.upfront) {
    flags.push({
      level: "yellow",
      scenario: "AA3",
      reason: "The shares are issued upfront and the company may buy back the unvested part. A company buying back its own shares must follow sections 76B to 76G of the Companies Act 1967 (or the buyback is made by a nominee). Check this works for the company before signing.",
      field: "AA22",
    });
  }
  if (r.complex && r.sharesPay && r.issueMethod === "transfer") {
    flags.push({
      level: "green",
      scenario: "AA4",
      reason: "The shares come from an existing shareholder, who must sign the share transfer; stamp duty is payable on it (borne by the company unless agreed otherwise). Check the transferring shareholder agrees.",
      field: "AA23",
    });
  }
  if (r.complex && r.equity && (r.callOption || r.badLeaver === "fmv" || r.goodPrice === "fmv")) {
    flags.push({
      level: "green",
      scenario: "AA11",
      reason: "Some buyback prices are at fair market value, as determined by the Board. Agreeing the valuation method now (for example, the price of the last funding round) avoids a dispute later.",
      field: "AA28",
    });
  }
  if (r.companySide && (r.ipOwner === "advisor" || r.ipOwner === "advisor_licensed")) {
    flags.push({
      level: "yellow",
      scenario: "AA5",
      reason: `The advisor keeps the IP they create${r.ipOwner === "advisor_licensed" ? ", and the company gets a licence to use it" : ", and the company gets no licence"}. Investors usually expect the company to own IP that is core to its business — check this is enough.`,
      field: "AA11",
    });
  }
  if (!r.atLeast("standard") && r.companySide) {
    flags.push({
      level: "green",
      scenario: "AA6",
      reason: "Basic has no intellectual property clause. If the advisor will create anything for the company (content, materials, code), choose Standard or Complex so it is clear who owns it.",
      field: "AA0",
    });
  }
  if (r.atLeast("standard") && r.companySide && r.competitors === "free") {
    flags.push({ level: "yellow", scenario: "AA7", reason: "The advisor may advise your competitors, provided they keep your information confidential. Check this is intended.", field: "AA7" });
  }
  if (r.complex) {
    flags.push({
      level: "yellow",
      scenario: "AA8",
      reason: "The Complex terms not in the FD Lite master — the share terms in Schedule 1 (buyback, transfer, call option, re-designation, drag along), non-disparagement, promotional rights, failure to contribute and the IP assignment — are Founders Doc's own wording from its advisor agreement precedents. Have your lawyer check them against your constitution and any shareholders' agreement.",
      field: "AA0",
    });
  }

  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (key(str(company.name)) && key(str(company.name)) === key(str(advisor.name))) {
    flags.push({ level: "red", scenario: "AA9", reason: "The company is also named as the advisor. A party cannot appoint itself — check the parties.", field: "parties" });
  }

  for (const q of questionsFor(a)) {
    const why = problemWith(q, a[q.id]);
    if (why) flags.push({ level: "red", scenario: "AA10", reason: `${q.text} — "${str(a[q.id])}". ${why}`, field: q.id });
  }
  return { flags };
}
