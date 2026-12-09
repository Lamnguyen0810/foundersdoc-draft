/**
 * Answers → Advisor Agreement.
 *
 * Deterministic, as the other assemblers are: the same answers give the same
 * agreement from the wording in data/master.ts, with nothing invented. The
 * level (AA0) decides which of the FD Lite menu's clauses go in; the answers
 * pick each clause's version, Table A's entries and Schedule 1. FD AI's only
 * part is the review of the answers (server.ts).
 */

import type { Block } from "../contract/parse";
import { amt, bigWords, num } from "../ipaa/assemble";
import { formatDate, joinAnd, numberWords, parseDate, todaySingapore } from "../termsheet/format";
import {
  AGREED, BETWEEN, BOARD_NOT_DIRECTOR, BOARD_SEAT, DEFINITIONS, ENDING, INTERPRETATION, KEY_DIRECTOR, KEY_NOT_DIRECTOR, MADE_ON,
  PARTIES_COLLECTIVE, PARTY_COMPANY, PARTY_INDIVIDUAL, PAY, ROLE, SCHEDULE_LEAD, SCHEDULE_TERMS, SCHEDULE_TITLE, SECTIONS, SIGNING_LEAD,
  SIGNING_TITLE, SUBCONTRACT, TABLE_A_NOTE, TABLE_A_TITLE, TIME, TITLE, VESTING, WHEREAS, type MasterClause, type MasterSub,
} from "./data/master";
import { applyDefaults, levelOf, type Level } from "./questions";
import type { AdvisorInput, Answers, Flag, Party } from "./types";

export interface Assembled {
  blocks: Block[];
  missing: string[];
  flags: Flag[];
  fields: Record<string, string>;
  included: string[];
}

const GAP = "[●]";
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ", ").trim();
const LEVEL_RANK: Record<Level, number> = { basic: 1, standard: 2, complex: 3 };

/** Fields that may legitimately be empty (an optional tail). */
/**
 * Cross-references in bold, as the master sets them: "**Clause 2.1
 * (Commencement)**", "**item (1) of Table A (Summary of Advisor Terms)**",
 * "**Schedule 1 (Vesting Schedule)**". Already bold: left alone.
 */
export function boldRefs(text: string): string {
  return text.replace(
    /(\*\*)?((?:Clauses? \d+(?:\.\d+)*(?: (?:and|or|to) \d+(?:\.\d+)*)?|item \(\d+\) of Table A|Schedule \d+) \((?:[^()]|\([^()]*\))+\))(\*\*)?/g,
    (m, a: string | undefined, ref: string, b: string | undefined) => (a || b ? m : `**${ref}**`),
  );
}

const MAY_BE_EMPTY = new Set(["shares_def_tail", "key_director", "board_no_director", "fee_per", "renew", "renew_tail", "esop_doc", "remit"]);

/** 2 → "two (2)"; anything else → [●]. */
function counted(n: number): string {
  return Number.isFinite(n) && Number.isInteger(n) && n > 0 && n < 1000 ? `${numberWords(n)} (${n})` : GAP;
}

/** S$2,000 → "S$2,000"; NaN → [●]. */
function sgd(n: number): string {
  return Number.isFinite(n) ? `S$${n.toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}` : GAP;
}

/** A whole number of shares: "10,000 (ten thousand)". */
function shares(n: number): string {
  return Number.isFinite(n) && Number.isInteger(n) && n > 0 ? `${n.toLocaleString("en-GB")} (${bigWords(n)})` : GAP;
}

/** "The source code." → "the source code", keeping an acronym or a name. */
function asPhrase(s: string): string {
  const t = s.trim().replace(/[.;\s]+$/, "");
  if (!t) return "";
  return /^[A-Z][a-z]/.test(t) && !/^[A-Z][a-z]+ [A-Z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}

/** A list with items dropped, re-lettered, its "; and" / "." endings moved. */
function relist(items: MasterSub[], original: MasterSub[] = items): MasterSub[] {
  const numbered = items.filter((s) => s.ref);
  if (numbered.length === 0) return items;
  const all = original.filter((s) => s.ref);
  /* Paragraphs that are full sentences (capital, full stop) are only re-lettered. */
  if (all.every((s) => /^[A-Z]/.test(s.text.trim()) && /\.$/.test(s.text.trim()))) {
    let k = 0;
    return items.map((s) => (s.ref ? { ...s, ref: `(${String.fromCharCode(97 + k++)})` } : s));
  }
  const origLast = all[all.length - 1].text.trim();
  const end = /,$/.test(origLast) ? "," : /;$/.test(origLast) ? ";" : ".";
  const conj = numbered.map((s) => /;\s*(and\/or|and|or)\s*$/.exec(s.text.trim())?.[1]).find(Boolean) ?? "and";
  let i = 0;
  return items.map((s) => {
    if (!s.ref) return s;
    const last = i === numbered.length - 1;
    const penult = i === numbered.length - 2;
    let text = s.text.replace(/\s*(;\s*(and\/or|and|or)|;|,|\.)\s*$/, "");
    if (last) text += end;
    else if (penult) text += `; ${conj}`;
    else text += ";";
    const ref = `(${String.fromCharCode(97 + i)})`;
    i += 1;
    return { ...s, ref, text };
  });
}

/** Everything the answers decide, read once — shared with the checks. */
export function readAnswers(a: Answers) {
  const level = levelOf(a);
  const atLeast = (l: Level) => LEVEL_RANK[level] >= LEVEL_RANK[l];
  const complex = atLeast("complex");
  const companySide = str(a.AA1) !== "advisor";

  const role = str(a.AA2) || "consultant";
  const domain = asPhrase(str(a.AA2a));
  const services = asPhrase(str(a.AA3));
  const start = str(a.AA3a);
  const subcontract = atLeast("standard") ? str(a.AA4) || "no" : "no";
  const boardSeat = complex && str(a.AA5) === "yes";
  const frequency = str(a.AA6) || "adhoc";
  const hours = str(a.AA6a);

  const competitors = str(a.AA7) || (companySide ? "consent" : "free");
  const disclose = complex && str(a.AA8) === "yes";
  const otherJob = complex ? str(a.AA9) || "free" : "free";
  const performance = str(a.AA10) || (companySide ? "board" : "good_faith");

  /* Pay: Basic cash only; Standard cash or ESOP options (AA15); Complex AA16. */
  const pay = complex ? str(a.AA16) || "cash_shares" : atLeast("standard") ? str(a.AA15) || "cash" : "cash";
  const equity = pay === "cash_options" || pay === "cash_shares";
  const optionsPay = pay === "cash_options";
  const sharesPay = pay === "cash_shares";
  const cashBasis = str(a.AA17) || "time";
  const fee = amt(str(a.AA17a));
  const cycle = str(a.AA17b) === "quarter" ? "quarter" : "month";
  const payDays = num(str(a.AA17c) || "14");
  const expenses = str(a.AA18) || (companySide ? "pre_approved" : "receipts");
  const cap = amt(str(a.AA18a));

  const shareNumber = amt(str(a.AA19));
  const vesting = str(a.AA20) || "time";
  const vestMonths = num(str(a.AA20a) || "12");
  const vestEvery = str(a.AA20b) || "quarter";
  const milestones = str(a.AA20c);
  const exercise = str(a.AA21) || "nominal";
  const upfront = complex && sharesPay && str(a.AA22) === "before";
  const issueMethod = complex && sharesPay ? str(a.AA23) || "new" : optionsPay ? "esop" : "new";
  /* Standard's options are under the ESOP; Complex options from the ESOP pool too unless shares say otherwise. */
  const esop = equity && (optionsPay || issueMethod === "esop");
  const transfer = complex && equity ? str(a.AA24) || "approval" : equity ? "approval" : "none";
  const redesignate = complex && equity && str(a.AA25) === "yes";
  const callOption = complex && sharesPay && str(a.AA26) === "yes";
  const goodLeaver = complex && equity ? str(a.AA27) || (companySide ? "buyback" : "keep") : "keep";
  const goodPrice = str(a.AA27a) || "fmv";
  const badLeaver = complex && equity ? str(a.AA28) || (companySide ? "nominal" : "fmv") : "no";
  const agreedPrice = amt(str(a.AA28a));
  const discount = num(str(a.AA28b) || "20");

  const ipOwner = atLeast("standard") ? str(a.AA11) || (companySide ? "company" : "advisor_licensed") : "none";
  const promo = complex ? str(a.AA12) || (companySide ? "yes" : "no") : "none";
  const investor = complex && str(a.AA13) === "yes";

  const ending = str(a.AA14) || "notice";
  const noticeWeeks = num(str(a.AA14a) || "2");
  const termMonths = num(str(a.AA14b) || "12");
  const renewable = str(a.AA14c) !== "no";

  return {
    level, atLeast, complex, companySide, role, domain, services, start, subcontract, boardSeat, frequency, hours, competitors, disclose, otherJob,
    performance, pay, equity, optionsPay, sharesPay, cashBasis, fee, cycle, payDays, expenses, cap, shareNumber, vesting, vestMonths, vestEvery,
    milestones, exercise, upfront, issueMethod, esop, transfer, redesignate, callOption, goodLeaver, goodPrice, badLeaver, agreedPrice, discount,
    ipOwner, promo, investor, ending, noticeWeeks, termMonths, renewable,
  };
}

export type Read = ReturnType<typeof readAnswers>;

export function assemble(input: AdvisorInput): Assembled {
  const a: Answers = applyDefaults(input.answers);
  const { company, advisor } = input;
  const missing = new Set<string>();
  const flags: Flag[] = [];
  const today = parseDate(input.date) ?? todaySingapore();
  const r = readAnswers(a);
  const own: string[] = [];
  if (r.services) own.push("the services");
  if (r.domain) own.push("the advisor's area of guidance");
  if (r.milestones) own.push("the vesting milestones");

  const repurchase = r.complex && r.equity && (r.badLeaver !== "no" || r.goodLeaver !== "keep");
  const licence = r.ipOwner === "advisor_licensed" || r.ipOwner === "company_licensed";
  const companyOwns = r.ipOwner === "company" || r.ipOwner === "company_licensed";
  const drag = r.complex && r.equity;

  /* ── which version of each clause ──────────────────────────────────── */
  const keep = (when?: string): boolean => {
    switch (when) {
      case undefined: return true;
      case "standard": return r.atLeast("standard");
      case "basic_only": return !r.atLeast("standard");
      case "complex": return r.complex;
      case "equity": return r.equity;
      case "options": return r.optionsPay;
      case "complex_equity": return r.complex && r.equity;
      case "esop": return r.esop;
      case "upfront": return r.upfront;
      case "transferred": return r.complex && r.sharesPay && r.issueMethod === "transfer";
      case "drag": return drag;
      case "board_def": return r.complex || r.equity;
      case "open_ended": return r.ending !== "fixed";
      case "fixed_term": return r.ending === "fixed";
      case "competitors_consent": return r.atLeast("standard") && r.competitors === "consent";
      case "competitors_no": return r.atLeast("standard") && r.competitors === "no";
      case "competitors_free": return r.atLeast("standard") && r.competitors === "free";
      case "disclose": return r.disclose;
      case "other_job_consent": return r.complex && r.otherJob === "consent";
      case "other_job_no": return r.complex && r.otherJob === "no";
      case "performance_board": return r.complex && r.performance === "board";
      case "performance_third_party": return r.complex && r.performance === "third_party";
      case "performance_good_faith": return r.complex && r.performance === "good_faith";
      case "expenses_none": return r.expenses === "none";
      case "expenses_pre_approved": return r.expenses === "pre_approved";
      case "expenses_receipts": return r.expenses === "receipts";
      case "expenses_capped": return r.expenses === "capped";
      case "promo_yes": return r.promo === "yes";
      case "promo_no": return r.promo === "no";
      case "ip": return r.atLeast("standard");
      case "licence": return licence;
      case "ip_protect": return r.complex && companyOwns;
      case "end_fixed": return r.ending === "fixed";
      case "end_breach": return r.ending === "breach";
      case "end_notice": return r.ending === "notice";
      case "repurchase": return repurchase;
      case "bad_buyback": return r.badLeaver !== "no";
      case "good_buyback": return r.goodLeaver === "buyback";
      case "good_forfeit": return r.goodLeaver === "forfeit";
      case "investor": return r.investor;
      case "transfer_approval": return r.equity && r.transfer === "approval";
      case "transfer_rofr": return r.complex && r.equity && r.transfer === "rofr";
      case "transfer_notify": return r.complex && r.equity && r.transfer === "notify";
      case "redesignate": return r.redesignate;
      case "call_option": return r.callOption;
      default: return true;
    }
  };

  /* ── the fields ────────────────────────────────────────────────────── */
  if (!r.services) missing.add("the description of the services");
  if (r.role === "key" && !r.domain) missing.add("the area the advisor guides on");
  if (["fixed", "adhoc"].includes(r.frequency) && r.atLeast("standard") && !r.hours) missing.add("the time commitment");
  if (["time", "completion"].includes(r.cashBasis) && !Number.isFinite(r.fee)) missing.add("the fee");
  if (r.expenses === "capped" && !Number.isFinite(r.cap)) missing.add("the expenses limit");
  if (r.equity && !(Number.isFinite(r.shareNumber) && r.shareNumber > 0)) missing.add("the number of shares or options");

  const fmvBoard = "at their fair market value, as determined by the Board acting reasonably";
  const priceText = (kind: string) =>
    kind === "fmv"
      ? fmvBoard
      : kind === "discount"
        ? `at a price equal to their fair market value, as determined by the Board acting reasonably, less ${Number.isFinite(r.discount) && r.discount > 0 && r.discount < 100 ? `${numberWords(r.discount)} per cent. (${r.discount}%)` : GAP}`
        : kind === "agreed"
          ? `for an aggregate price of ${sgd(r.agreedPrice)}`
          : "for an aggregate price of S$1";
  if ((r.badLeaver === "agreed" || (r.goodLeaver === "buyback" && r.goodPrice === "agreed")) && r.complex && r.equity && !Number.isFinite(r.agreedPrice)) missing.add("the agreed buyback price");

  const exercisePrice: Record<string, string> = {
    free: "Nil",
    nominal: "S$1",
    discount: `A discount to the fair market value of the Advisor Shares at the date of grant, as determined by the Board: ${GAP}`,
    fmv: "The fair market value of the Advisor Shares at the date of grant, as determined by the Board",
  };

  const f: Record<string, string> = {
    date: formatDate(today),
    start: r.start || "The date of this Agreement",
    services: r.services ? r.services.charAt(0).toUpperCase() + r.services.slice(1).replace(/[.;]?$/, ".") : GAP,
    domain: r.domain || GAP,
    key_director: r.boardSeat ? KEY_DIRECTOR : KEY_NOT_DIRECTOR,
    board_no_director: r.boardSeat ? "" : BOARD_NOT_DIRECTOR,
    hours: r.hours || GAP,
    fee: sgd(r.fee),
    fee_per: r.cashBasis === "time" ? (r.cycle === "quarter" ? " per quarter" : " per month") : "",
    cycle: r.cycle === "quarter" ? "March, June, September and December (as applicable)" : "each month",
    pay_days: counted(r.payDays),
    cap: sgd(r.cap),
    notice: Number.isFinite(r.noticeWeeks) && r.noticeWeeks > 0 ? `${counted(r.noticeWeeks)} week${r.noticeWeeks === 1 ? "'s" : "s'"}` : GAP,
    term: Number.isFinite(r.termMonths) && r.termMonths > 0 ? `${counted(r.termMonths)} month${r.termMonths === 1 ? "" : "s"}` : GAP,
    renew: r.renewable ? ", renewable by mutual agreement in writing" : "",
    renew_tail: r.renewable ? ", unless extended by mutual agreement in writing" : "",
    remit: r.optionsPay ? "the remittance of the exercise price stated above and " : "",
    shares_def_tail: r.optionsPay ? ", including any shares issued on the exercise of the options granted to the Advisor under this Agreement" : "",
    ip_vest:
      r.ipOwner === "advisor"
        ? "shall remain the exclusive property of the Advisor"
        : r.ipOwner === "advisor_licensed"
          ? "shall remain the property of the Advisor, but are licensed to the Company in accordance with {{clause:licence}} (Grant of Licence)"
          : r.ipOwner === "company_licensed"
            ? "shall vest in and remain the property of the Company, which shall grant a licence to the Advisor in accordance with {{clause:licence}} (Grant of Licence)"
            : "shall vest in and remain the sole and exclusive property of the Company",
    lic_owner: r.ipOwner === "company_licensed" ? "Company" : "Advisor",
    lic_to: r.ipOwner === "company_licensed" ? "Advisor" : "Company",
    bad_price: priceText(r.badLeaver),
    good_price: priceText(r.goodPrice),
    esop_doc: r.esop ? ", including, where applicable, the rules of the share option plan that the Advisor Shares will be subject to" : "",
    instalment: r.vestEvery === "month" ? "monthly" : r.vestEvery === "year" ? "annual" : "quarterly",
    vest_months: Number.isFinite(r.vestMonths) && r.vestMonths > 0 ? `${counted(r.vestMonths)} month${r.vestMonths === 1 ? "" : "s"}` : GAP,
    milestones: r.milestones || GAP,
  };

  /* ── which clauses ─────────────────────────────────────────────────── */
  type Built = { id: string; heading: string; clauses: MasterClause[] };
  const built: Built[] = [];
  for (const sec of SECTIONS) {
    if (!keep(sec.when)) continue;
    const clauses = sec.clauses.filter((c) => keep(c.when));
    if (clauses.length) built.push({ id: sec.id, heading: sec.heading, clauses });
  }
  const clauseNo: Record<string, string> = {};
  built.forEach((s, i) => {
    f[`section:${s.id}`] = `Clause ${i + 1}`;
    s.clauses.forEach((c, k) => (clauseNo[c.id] = `${i + 1}.${k + 1}`));
  });
  for (const [id, n] of Object.entries(clauseNo)) f[`clause:${id}`] = `Clause ${n}`;

  /* Table A: the items in, numbered in order. */
  const items: string[] = ["start", "services", ...(r.atLeast("standard") ? ["time"] : []), "pay", "ending"];
  items.forEach((id, i) => (f[`item:${id}`] = `item (${i + 1})`));

  /* ── fill ──────────────────────────────────────────────────────────── */
  const fillOnce = (text: string, extra: Record<string, string> = {}) =>
    text.replace(/\{\{([\w:]+)\}\}/g, (_, k: string) => {
      const v = extra[k] ?? f[k];
      if (v === "" && MAY_BE_EMPTY.has(k)) return "";
      if (v === undefined || v === "") {
        if (k.startsWith("clause:") || k.startsWith("section:") || k.startsWith("item:")) return "this Agreement";
        missing.add(k);
        return GAP;
      }
      return v;
    });
  const fill = (text: string, extra: Record<string, string> = {}) => {
    let out = fillOnce(text, extra);
    if (out.includes("{{")) out = fillOnce(out, extra);
    return boldRefs(out.replace(/\bClause (\d+(?:\.\d+)*) (and|or|to) Clause (\d+(?:\.\d+)*)/g, "Clauses $1 $2 $3"));
  };

  /* ── the blocks ────────────────────────────────────────────────────── */
  const blocks: Block[] = [];
  const plain = (text: string, cont = false) => blocks.push({ kind: "plain", num: "", text, ...(cont ? { cont: true } : {}) });
  const sub = (n: string, text: string, level: 1 | 2 | 3 = 1) => blocks.push({ kind: "subclause", num: n, text, level });

  const partyText = (p: Party, label: string) => {
    const isCo = p.kind === "company";
    if (!str(p.name)) missing.add(`the ${label}'s name`);
    if (!str(p.id_no)) missing.add(`the ${label}'s ${isCo ? "registration number" : "ID or passport number"}`);
    if (!str(p.address)) missing.add(`the ${label}'s address`);
    return fill(isCo ? PARTY_COMPANY : PARTY_INDIVIDUAL, {
      name: str(p.name) || GAP,
      id_no: str(p.id_no) || GAP,
      jurisdiction: str(p.jurisdiction) || "Singapore",
      address: oneLine(str(p.address)) || GAP,
    });
  };

  blocks.push({ kind: "title", num: "", text: TITLE });
  plain(fill(MADE_ON));
  plain(BETWEEN);
  blocks.push({ kind: "party", num: "(1)", text: `${partyText(company, "Company")} (the "**Company**"); and` });
  blocks.push({ kind: "party", num: "(2)", text: `${partyText(advisor, "Advisor")} (the "**Advisor**"),` });
  plain(PARTIES_COLLECTIVE);
  plain(WHEREAS);

  /* Table A */
  plain(TABLE_A_TITLE);
  plain(TABLE_A_NOTE);
  /* As the master has it: "(per Clause x (Name))" on its own line, after the item's details. */
  const per = (clause: string, name: string) => {
    if (clauseNo[clause]) plain(`(per **Clause ${clauseNo[clause]} (${name})**)`, true);
  };
  items.forEach((id, i) => {
    const n = `(${i + 1})`;
    if (id === "start") {
      sub(n, `**Commencement Date:** ${fill('{{start}} ("**Commencement Date**")')}`);
    } else if (id === "services") {
      sub(n, `**Scope of Services:** ${f.services}`);
      const lines = [fill(ROLE[r.role] ?? ROLE.consultant), SUBCONTRACT[r.subcontract] ?? SUBCONTRACT.no, ...(r.boardSeat ? [BOARD_SEAT] : [])];
      lines.forEach((t, k) => sub(`(${String.fromCharCode(97 + k)})`, t.trim(), 2));
      per("services", "Services");
    } else if (id === "time") {
      sub(n, `**Time Commitment:** ${fill(TIME[r.frequency] ?? TIME.adhoc)}`);
      per("commitment", "Commitment");
    } else if (id === "pay") {
      const cash = fill(PAY[r.cashBasis] ?? PAY.time);
      const parts = [cash, ...(r.equity ? [fill(r.optionsPay ? PAY.options : PAY.shares)] : [])];
      if (parts.length === 1) sub(n, `**Remuneration:** ${parts[0]}.`);
      else {
        sub(n, `**Remuneration:**`);
        parts.forEach((t, k) => sub(`(${String.fromCharCode(97 + k)})`, `${t}${k === parts.length - 1 ? "." : "; and"}`, 2));
      }
      per("consideration", "Consideration");
    } else if (id === "ending") {
      const end = fill(ENDING[r.ending] ?? ENDING.notice);
      sub(n, `**Termination of Agreement:** ${end.charAt(0).toUpperCase() + end.slice(1)}.`);
      per("termination", "Termination of Agreement");
    }
  });
  plain(AGREED);

  const included: string[] = [];
  const prune = (list: MasterSub[]): MasterSub[] => {
    const kept = list.filter((s) => keep(s.when));
    return kept.length === list.length ? kept : relist(kept, list);
  };
  const emit = (s: MasterSub, level: 1 | 2 | 3) => {
    const text = fill(s.text);
    if (s.ref) sub(s.ref, text, level);
    else if (text) plain(text, true);
    for (const x of prune(s.subs ?? [])) emit(x, Math.min(3, level + 1) as 1 | 2 | 3);
  };

  const defs = DEFINITIONS.filter((d) => keep(d.when));
  built.forEach((sec, si) => {
    blocks.push({ kind: "section", num: "", text: `${si + 1}. ${sec.heading}` });
    sec.clauses.forEach((c, ci) => {
      included.push(c.id);
      blocks.push({ kind: "clause", num: `${si + 1}.${ci + 1}`, text: fill(c.text) });
      if (c.id === "definitions") {
        defs.forEach((d, i) => {
          const last = i === defs.length - 1;
          let text = fill(d.text).replace(/\s*(;\s*and|;|\.|:)\s*$/, "");
          if (d.subs) {
            plain(`"**${d.term}**" ${text}:`, true);
            for (const s of prune(d.subs)) emit(s, 1);
            if (d.tail) plain(fill(d.tail).replace(/\s*(;\s*and|;|\.)\s*$/, "") + (last ? "." : i === defs.length - 2 ? "; and" : ";"), true);
            return;
          }
          text += last ? "." : i === defs.length - 2 ? "; and" : ";";
          plain(`"**${d.term}**" ${text}`, true);
        });
        return;
      }
      if (c.id === "interpretation") {
        INTERPRETATION.forEach((x, i) => sub(`(${String.fromCharCode(97 + i)})`, fill(x), 1));
        return;
      }
      for (const s of prune(c.subs ?? [])) emit(s, 1);
      if (c.tail) plain(fill(c.tail), true);
    });
  });

  /* ── the signing page ──────────────────────────────────────────────── */
  blocks.push({ kind: "page-break", num: "", text: "" });
  plain(`**${SIGNING_TITLE}**`);
  plain(SIGNING_LEAD);
  const line = "_____________________";
  const signFor = (p: Party, label: string) => {
    const nm = str(p.name) || GAP;
    plain(`**The ${label}**`);
    if (p.kind === "company") {
      blocks.push({ kind: "sign-head", num: "", text: `**For and on Behalf of ${nm}**` });
      for (const l of [`By: ${line}`, `Name: ${str(p.signatory_name) || GAP}`, `Title: ${str(p.signatory_title) || GAP}`, `Email: ${str(p.email) || GAP}`])
        blocks.push({ kind: "sign", num: "", text: l });
      if (!str(p.signatory_name)) missing.add(`the ${label}'s signatory`);
    } else {
      blocks.push({ kind: "sign-head", num: "", text: `**Signed by ${nm}**` });
      for (const l of [`By: ${line}`, `Name: ${nm}`, `Email: ${str(p.email) || GAP}`]) blocks.push({ kind: "sign", num: "", text: l });
    }
    if (!str(p.email)) missing.add(`the ${label}'s email`);
  };
  signFor(company, "Company");
  signFor(advisor, "Advisor");

  /* ── Schedule 1 (shares or options) ────────────────────────────────── */
  if (r.equity) {
    blocks.push({ kind: "page-break", num: "", text: "" });
    blocks.push({ kind: "section", num: "", text: "SCHEDULE 1" });
    plain(`**${SCHEDULE_TITLE}**`);
    plain(SCHEDULE_LEAD[r.optionsPay ? "options" : r.upfront ? "upfront" : "issued"]);
    const rows: [string, string][] = [
      ["Time Period / Milestone", fill(VESTING[r.vesting] ?? VESTING.time)],
      [r.optionsPay ? "No. of Options (each over one Advisor Share)" : "No. of Advisor Shares Issued to the Advisor", shares(r.shareNumber)],
      ["Class of Shares", "Ordinary shares"],
      ...(r.optionsPay ? ([["Aggregate Exercise Price", exercisePrice[r.exercise] ?? exercisePrice.nominal]] as [string, string][]) : []),
    ];
    /* The master's table (Word sets these lines as its columns). */
    rows.forEach(([k, v]) => plain(`**${k}:** ${v}`));
    if (r.vesting === "milestone" && !r.milestones) missing.add("the vesting milestones");
    plain("The Advisor Shares shall be issued subject to the following terms:");
    const terms = SCHEDULE_TERMS.filter((t) => keep(t.when));
    terms.forEach((t, i) => {
      blocks.push({ kind: "clause", num: `${i + 1}.`, text: fill(t.text) });
      for (const s of prune(t.subs ?? [])) emit(s, 1);
      included.push(`schedule:${t.id}`);
    });
  }

  /* ── what the lawyer should know ───────────────────────────────────── */
  if (own.length) {
    flags.push({ level: "yellow", scenario: "AA21", title: "Your own wording", reason: `Wording you typed has gone into the agreement as written: ${joinAnd(own)}. Have your lawyer check it.` });
  }

  return { blocks, missing: Array.from(missing), flags, fields: f, included };
}
