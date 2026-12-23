import { directorsOf, holdersOf, isCorporate, lastFye, longDate, BLANK, type Input, type Values } from "./generate";
import type { CosecCompany } from "./types";
import { agmPaperValues, answerLine, planOf } from "./agm-method";

/**
 * Precedents (0426, Rachel's three rules of 22 Dec 2026):
 *   1. a document uploaded to the dashboard stays exactly as it was (same file, same bytes);
 *   2. a document we generate has the precedent's style, format and structure, and only the case wording changes;
 *   3. what is downloaded is exactly what was generated.
 *
 * So a precedent is a Word file (private/cosec-templates/…) laid out as the secretary provider's own, with a
 * tag for every case-specific word. Filling it (lib/cosec/precedent-fill.ts) replaces the tags and touches
 * nothing else: fonts, spacing, header, footer, page layout and every other part of the file stay as they are.
 * The page shows the filled file itself as the preview, and the download is that same file.
 *
 * This file is pure: what to ask, and the words each tag gets.
 */

export type PrecedentDef = {
  id: string;
  title: string;
  about: string;
  /** The precedent it follows, as shown to the team. */
  source: string;
  /** The template, in private/cosec-templates. */
  file: string;
  signs: string;
  inputs: (c: CosecCompany) => Input[];
  defaults: (c: CosecCompany, today: string) => Values;
  data: (c: CosecCompany, v: Values) => Record<string, unknown>;
  fileName: (c: CosecCompany, v: Values) => string;
  checks?: (c: CosecCompany, v: Values) => string[];
};

const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOTS = ".".repeat(62);
const up = (s: string) => s.toUpperCase();
/** "7 Temasek Boulevard, #12-07, Suntec Tower One, Singapore 038987" → the precedent's "7 TEMASEK BOULEVARD #12-07 SUNTEC TOWER ONE SINGAPORE 038987". */
export const precedentAddress = (s?: string) => up((s ?? "").replace(/,/g, " ").replace(/\s+/g, " ").trim());
const isoOk = (iso?: string) => !!iso && /^\d{4}-\d{2}-\d{2}$/.test(iso);
const safe = (x: string) => x.replace(/[^A-Za-z0-9 .-]+/g, "").replace(/\s+/g, " ").trim();

type Pair = [string | null, string | null];
/** Two columns, as the precedent: companies on the left and people on the right when there are both; otherwise
 *  in reading order. `withCompany`: the company itself signs first, for the treasury shares it holds, as in the
 *  precedent's consent to shorter notice. */
export function holderPairs(c: CosecCompany, withCompany = false): Pair[] {
  const self = c.name.trim().toLowerCase();
  const names = holdersOf(c)
    .map((h) => h.name)
    .filter((n) => n.trim().toLowerCase() !== self);
  const corp = [...(withCompany ? [c.name] : []), ...names.filter(isCorporate)];
  const people = names.filter((n) => !isCorporate(n));
  const out: Pair[] = [];
  if (corp.length && people.length) {
    for (let i = 0; i < Math.max(corp.length, people.length); i++) out.push([corp[i] ?? null, people[i] ?? null]);
  } else {
    const all = [...corp, ...people];
    for (let i = 0; i < all.length; i += 2) out.push([all[i], all[i + 1] ?? null]);
  }
  return out;
}
/** The company holds treasury shares (on the file's share capital, or listed as its own shareholder). */
export const holdsTreasury = (c: CosecCompany) => (c.data.shares?.treasury ?? 0) > 0 || holdersOf(c).some((h) => h.name.trim().toLowerCase() === c.name.trim().toLowerCase());
const holderLines = (name: string | null) => (!name ? ["", "", ""] : isCorporate(name) ? ["", "Corporate Shareholder / Representative", up(name)] : [up(name), "Shareholder", ""]);

export function directorRows(c: CosecCompany) {
  const d = directorsOf(c).map((p) => up(p.name));
  const rows: Record<string, string>[] = [];
  const list = d.length ? d : [""];
  for (let i = 0; i < list.length; i += 2) {
    const r = list[i + 1];
    rows.push({ lDots: DOTS, l: list[i], lCap: "Director", rDots: r === undefined ? "" : DOTS, r: r ?? "", rCap: r === undefined ? "" : "Director" });
  }
  return rows;
}

const agmPapers: PrecedentDef = {
  id: "agm-papers",
  title: "AGM papers – full pack (secretary provider's format)",
  about: "Annual return declaration, directors' resolutions, consent to shorter notice, notice of AGM and minutes, in one Word file laid out exactly as the secretary provider's AGM papers.",
  source: "secretary provider's AGM papers",
  file: "agm-papers.docx",
  signs: "All the directors; every shareholder signs the consent to shorter notice",
  inputs: (c) => [
    { key: "fyEnd", label: "Financial year ended", kind: "date" },
    {
      key: "audit",
      label: "Financial statements",
      kind: "select",
      options: [
        ["audited", "Audited"],
        ["unaudited", "Unaudited"],
      ],
    },
    { key: "auditor", label: "Auditor (if audited)", kind: "text", hint: "As on the Bizfile, e.g. the audit firm's full name." },
    { key: "dividend", label: "Dividend (S$)", kind: "text", hint: "00.00 for none, as in the precedent." },
    { key: "agmDate", label: "AGM date", kind: "date", hint: "Blank: left as a line to fill in." },
    { key: "time", label: "Time", kind: "text" },
    { key: "venue", label: "Venue", kind: "text", full: true, hint: "Defaults to the registered office." },
    { key: "chair", label: "Chairperson", kind: "select", options: directorsOf(c).map((p) => [p.name, p.name] as [string, string]) },
    {
      key: "treasury",
      label: "Company signs the consent for its treasury shares?",
      kind: "select",
      options: [
        ["yes", "Yes, as in the precedent"],
        ["no", "No"],
      ],
      hint: "The precedent's consent to shorter notice is also signed by the company itself.",
    },
  ],
  defaults: (c, today) => {
    const fyEnd = lastFye(c.fye, today);
    /* 0429: the client's answer to "how will the AGM be held?" fills the date, time and venue */
    const a = agmPaperValues(c, fyEnd);
    return { fyEnd, audit: "audited", auditor: "", dividend: "00.00", agmDate: a.agmDate ?? "", time: a.time ?? "9am", venue: a.venue ?? c.registeredOffice ?? "", chair: directorsOf(c)[0]?.name ?? "", treasury: holdsTreasury(c) ? "yes" : "no" };
  },
  data: (c, v) => {
    const audited = v.audit !== "unaudited";
    const fy = isoOk(v.fyEnd) ? v.fyEnd : "";
    const [y, m, d] = fy ? fy.split("-").map(Number) : [0, 0, 0];
    const agm = isoOk(v.agmDate) ? longDate(v.agmDate) : "";
    const rows = holderPairs(c, v.treasury === "yes").map(([l, r]) => {
      const [l1, l2, l3] = holderLines(l);
      const [r1, r2, r3] = holderLines(r);
      return { lDots: l ? DOTS : "", l1, l2, l3, rDots: r ? DOTS : "", r1, r2, r3 };
    });
    return {
      COMPANY: up(c.name),
      UEN: c.uen ?? "",
      ADDRESS: precedentAddress(c.registeredOffice),
      FYE: fy ? up(`${d} ${LONG[m - 1]} ${y}`) : BLANK,
      fyeText: fy ? `${d} ${LONG[m - 1]} ${y}` : BLANK,
      audited,
      audLower: audited ? "audited" : "unaudited",
      audTitle: audited ? "Audited" : "Unaudited",
      AUDITOR: up(v.auditor?.trim() || BLANK),
      dividend: v.dividend?.trim() || "00.00",
      agmOn: agm || `the ${BLANK}`,
      agmHeldOn: agm ? ` ${agm}` : BLANK,
      noticeDate: agm,
      time: v.time?.trim() || "",
      VENUE: precedentAddress(v.venue?.trim() || c.registeredOffice),
      CHAIR: up(v.chair?.trim() || BLANK),
      reelectAsAt: agm ? ` ${agm}` : BLANK,
      nAgmD: audited ? 4 : 3,
      nRe: audited ? 5 : 4,
      nAob: audited ? 6 : 5,
      dirRows: directorRows(c),
      holderRows: rows.length ? rows : [{ lDots: DOTS, l1: "", l2: "", l3: "", rDots: "", r1: "", r2: "", r3: "" }],
    };
  },
  fileName: (c, v) => `${safe((c.data.shortName || c.name).replace(/\b(Pte\.?|Ltd\.?|Private|Limited)(?=\s|$)/gi, ""))} - AGM papers FY${isoOk(v.fyEnd) ? v.fyEnd.slice(0, 4) : ""}.docx`.replace(/ FY\.docx$/, ".docx"),
  checks: (c, v) => {
    const out: string[] = [];
    if (v.audit !== "unaudited" && !v.auditor?.trim()) out.push("Audited, but no auditor named: the auditor prints as a line to fill in.");
    if (!directorsOf(c).length) out.push("No current director on People and shares.");
    if (!holdersOf(c).length) out.push("No shareholders on People and shares: the consent to shorter notice has no one to sign.");
    if (c.data.rules?.noAgm) out.push("This file is marked 'no AGM is held'. These papers are for a meeting.");
    /* 0429: how the AGM will be held, as the client answered */
    const plan = isoOk(v.fyEnd) ? planOf(c, v.fyEnd) : undefined;
    if (!plan?.answer) out.push("How the AGM will be held has not been confirmed with the client yet (see \"How will the AGM be held?\" on the Generate page).");
    else if (plan.answer.way === "written") out.push("The client chose resolutions in writing (no meeting): use \"Members' resolutions in lieu of AGM\" instead of these meeting papers.");
    else if (plan.answer.way === "virtual") out.push(`The client chose ${answerLine(plan.answer)}. These papers name a venue: check the notice suits a hybrid or virtual meeting.`);
    return out;
  },
};

export const PRECEDENTS: PrecedentDef[] = [agmPapers];
export const precedentById = (id: string) => PRECEDENTS.find((p) => p.id === id);
