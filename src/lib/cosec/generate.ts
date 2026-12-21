import { current } from "./checks";
import type { CosecCompany } from "./types";

/**
 * Generate document (0424): the company secretarial papers the secretary provider prepares again and again,
 * filled in from the client's dashboard. Built from the provider's own papers in our clients' files (AGM
 * papers, post-incorporation pack, appointment of secretary, allotment) and checked against the Companies
 * Act 1967 on the firm's statute tool (snapshot of 11 Dec 2026):
 *
 *   s 28    change of name by special resolution        s 171   secretary (resident in Singapore; not the sole director)
 *   s 145   resident director; resignation (4A)–(5)     s 173C  signed consents kept at the registered office
 *   s 161   members' approval before shares are issued  s 175A  private company need not hold an AGM
 *   s 177   AGM on shorter notice: all members agree    s 184A  resolutions by written means (special: 75%)
 *   s 386AG / 386AH  notice to registrable controllers
 *
 * Nothing private is filled in: ID numbers, people's addresses and dates of birth are left as lines to be
 * completed by hand, as the dashboard never holds them. Pure: the page draws the preview from the same
 * model the Word file is built from.
 */

/* ── The document model ─────────────────────────────────────────────── */

export type Signer = { name: string; cap: string };
export type Block =
  | { t: "title"; text: string }
  | { t: "h"; text: string }
  | { t: "p"; text: string; bold?: boolean; center?: boolean; small?: boolean }
  | { t: "res"; n: string; title?: string; text: string[] }
  | { t: "items"; items: string[] }
  | { t: "table"; columns: string[]; rows: string[][] }
  | { t: "sign"; signers: Signer[]; date?: boolean }
  | { t: "lines"; rows: [string, string][] };
export type Page = { blocks: Block[]; header?: "company" | "none" };
export type GenDoc = { title: string; file: string; company: { name: string; uen?: string; extra?: string[] }; pages: Page[] };

/* ── What the team types ────────────────────────────────────────────── */

export type InputKind = "text" | "date" | "number" | "select" | "textarea";
export type Input = { key: string; label: string; kind: InputKind; options?: [string, string][]; hint?: string; full?: boolean };
export type Values = Record<string, string>;

export type GroupKey = "A" | "B" | "C" | "D";
export const GROUPS: Record<GroupKey, string> = {
  A: "Every year – AGM pack",
  B: "New company – post-incorporation pack",
  C: "Taking over as secretary",
  D: "Changes during the year",
};

export type DocDef = {
  id: string;
  n: number;
  group: GroupKey;
  title: string;
  /** One line under the title on the page. */
  about: string;
  /** Who signs, shown on the page. */
  signs: string;
  inputs: (c: CosecCompany) => Input[];
  defaults: (c: CosecCompany, today: string) => Values;
  build: (c: CosecCompany, v: Values) => GenDoc;
  /** Things the team should check before sending it out (shown on the page, never in the document). */
  checks?: (c: CosecCompany, v: Values) => string[];
};

/* ── Helpers ────────────────────────────────────────────────────────── */

const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const BLANK = "____________________";
const SHORT_BLANK = "__________";

/** "2026-06-30" → "30 June 2026"; empty → a line to fill in. */
export function longDate(iso?: string, blank = BLANK): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return blank;
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${LONG[m - 1]} ${y}`;
}
const or = (v: string | undefined, blank = BLANK) => (v && v.trim() ? v.trim() : blank);
const num = (v?: string) => {
  const n = Number(String(v ?? "").replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const count = (n: number) => n.toLocaleString("en-SG");
const shareWord = (n: number) => (n === 1 ? "share" : "shares");
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** The last financial year end on or before `today`, as an ISO date. */
export function lastFye(fye: string, today: string): string {
  const [mm, dd] = fye.split("-").map(Number);
  let y = Number(today.slice(0, 4));
  const at = (yr: number) => `${yr}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  if (at(y) > today) y -= 1;
  return at(y);
}

/** Looks like a company, fund or trust rather than a person: it signs by an authorised person. */
export const isCorporate = (name: string) => /\b(pte|ltd|limited|llp|llc|inc|corp|corporation|plc|gmbh|bv|sa|ag|fund|trust|holdings|ventures|capital|partners|investments?|l\.?p\.?)\b\.?/i.test(name);

export const directorsOf = (c: CosecCompany) => current(c.data.people).filter((p) => /director/i.test(p.role) && !/alternate/i.test(p.role));
export const secretaryOf = (c: CosecCompany) => current(c.data.people).find((p) => /secretary/i.test(p.role))?.name ?? "";
export const holdersOf = (c: CosecCompany) => (c.data.shareholders ?? []).filter((h) => h.shares > 0);
const shareClass = (c: CosecCompany) => c.data.shares?.class ?? (c.data.shares?.classes?.length ? c.data.shares.classes[0].class : "Ordinary");

const directorSigners = (c: CosecCompany): Signer[] => {
  const d = directorsOf(c);
  return d.length ? d.map((p) => ({ name: p.name, cap: "Director" })) : [{ name: BLANK, cap: "Director" }];
};
const memberSigner = (name: string): Signer => (isCorporate(name) ? { name, cap: "Authorised signatory, for and on behalf of the member" } : { name, cap: "Member" });
const memberSigners = (c: CosecCompany): Signer[] => {
  const h = holdersOf(c);
  return h.length ? h.map((x) => memberSigner(x.name)) : [{ name: BLANK, cap: "Member" }];
};

const companyOf = (c: CosecCompany, extra?: string[]) => ({ name: c.name, uen: c.uen, extra });
/** "Zarvo Pay - Directors resolutions - FS and AGM - 30 June 2025.docx": letters, digits, spaces, dots and dashes only. */
const fileName = (c: CosecCompany, title: string, date?: string) => {
  const safe = (x: string) => x.replace(/[^A-Za-z0-9 .-]+/g, "").replace(/\s+/g, " ").trim();
  const name = `${safe((c.data.shortName || c.name).replace(/\b(Pte\.?|Ltd\.?|Private|Limited)(?=\s|$)/gi, ""))} - ${safe(title)}${date && longDate(date, "") ? ` - ${longDate(date, "")}` : ""}`.replace(/\s+-\s+-\s+/g, " - ");
  return `${name.replace(/[\s.-]+$/, "")}.docx`;
};

const lodge = (n: string): Block => ({
  t: "res",
  n,
  title: "Filing with ACRA",
  text: ["RESOLVED THAT the Company Secretary, or the Company's corporate service provider, be and is hereby authorised to make the necessary filings with the Accounting and Corporate Regulatory Authority (ACRA) in respect of the above resolutions for and on behalf of the Company."],
});
const driwHead = (c: CosecCompany, remaining = false): Block[] => [
  { t: "title", text: "DIRECTORS' RESOLUTIONS IN WRITING PURSUANT TO THE CONSTITUTION OF THE COMPANY" },
  {
    t: "p",
    text:
      directorsOf(c).length === 1
        ? `I, the ${remaining ? "remaining" : "sole"} Director of the Company, hereby pass the following resolutions in writing:`
        : `We, being all the ${remaining ? "remaining " : ""}Directors of the Company, hereby pass the following resolutions in writing:`,
  },
];
const driwSign = (c: CosecCompany): Block => ({ t: "sign", signers: directorSigners(c), date: true });

/* ── The AGM pack: shared inputs ────────────────────────────────────── */

const AUDIT: [string, string][] = [
  ["audited", "Audited"],
  ["unaudited", "Unaudited (exempt from audit)"],
];
const YESNO: [string, string][] = [
  ["yes", "Yes"],
  ["no", "No"],
];
const agmInputs = (c: CosecCompany, opts: { meeting?: boolean; notice?: boolean; chair?: boolean } = {}): Input[] => [
  { key: "fyEnd", label: "Financial year ended", kind: "date" },
  { key: "audit", label: "Financial statements", kind: "select", options: AUDIT },
  { key: "auditor", label: "Auditor (if audited)", kind: "text", hint: "Leave blank if the accounts are not audited." },
  { key: "dividend", label: "Dividend per share (S$, optional)", kind: "text", hint: "Leave blank for no dividend." },
  { key: "fees", label: "Directors' fees to approve?", kind: "select", options: YESNO },
  { key: "reelect", label: "Directors to be re-elected (optional)", kind: "text", hint: "Names, separated by commas. Blank: 'the Directors retiring under the Constitution'.", full: true },
  ...(opts.meeting
    ? [
        { key: "agmDate", label: "AGM date", kind: "date" as const },
        { key: "agmTime", label: "Time", kind: "text" as const, hint: "e.g. 10.00 a.m." },
        { key: "venue", label: "Venue", kind: "text" as const, full: true, hint: "Defaults to the registered office." },
      ]
    : []),
  ...(opts.notice ? [{ key: "byOrder", label: "Signed by (By Order of the Board)", kind: "select" as const, options: [...directorsOf(c).map((p) => [p.name, `${p.name} (Director)`] as [string, string]), ...(secretaryOf(c) ? [[secretaryOf(c), `${secretaryOf(c)} (Secretary)`] as [string, string]] : [])] }] : []),
  ...(opts.chair ? [{ key: "chair", label: "Chairman of the meeting", kind: "select" as const, options: directorsOf(c).map((p) => [p.name, p.name] as [string, string]) }] : []),
];
const agmDefaults = (c: CosecCompany, today: string): Values => ({
  fyEnd: lastFye(c.fye, today),
  audit: "unaudited",
  auditor: "",
  dividend: "",
  fees: "no",
  reelect: "",
  agmDate: "",
  agmTime: "",
  venue: c.registeredOffice ?? "",
  byOrder: secretaryOf(c) || directorsOf(c)[0]?.name || "",
  chair: directorsOf(c)[0]?.name ?? "",
});
const audited = (v: Values) => v.audit === "audited";
const fsWords = (v: Values) =>
  `the ${audited(v) ? "audited" : "unaudited"} financial statements of the Company for the financial year ended ${longDate(v.fyEnd)}, together with the Directors' Statement${audited(v) ? " and the Independent Auditor's Report" : ""}`;
/** "Chris Lane, Jamie Ng and Alex Koh". */
export const andList = (names: string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const reelectNames = (v: Values) =>
  (v.reelect ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
/** The re-election item: in the notice ("To re-elect …") or as a resolution ("… be re-elected as …"). */
const reelectText = (v: Values, notice: boolean) => {
  const names = reelectNames(v);
  if (!names.length)
    return notice
      ? "To re-elect the Directors retiring under the Constitution of the Company who, being eligible, offer themselves for re-election."
      : "the Directors retiring under the Constitution of the Company, being eligible, be re-elected as Directors of the Company.";
  const one = names.length === 1;
  return notice
    ? `To re-elect ${andList(names)}, who ${one ? "retires" : "retire"} under the Constitution of the Company and ${one ? "is" : "are"} eligible for re-election.`
    : `${andList(names)}, who ${one ? "retires" : "retire"} under the Constitution of the Company, be re-elected as ${one ? "a Director" : "Directors"} of the Company.`;
};
const agmExtra = (v: Values) => [`Financial year ended ${longDate(v.fyEnd)}`];
const agmChecks = (c: CosecCompany, v: Values): string[] => {
  const out: string[] = [];
  if (audited(v) && !v.auditor?.trim()) out.push("The accounts are marked audited but no auditor is named.");
  if (!directorsOf(c).length) out.push("No current director on the People page: the signature lines are left blank.");
  if (c.data.rules?.noAgm) out.push("This file is marked 'no AGM is held': use members' resolutions in lieu of AGM instead of a meeting.");
  return out;
};

/** The agenda items of an AGM, as the notice lists them ("To …") or the minutes record them ("It was resolved …"). */
function agmItems(v: Values, mode: "notice" | "minutes" | "lieu"): { title: string; text: string }[] {
  const said = (notice: string, done: string) => (mode === "notice" ? notice : done);
  const items: { title: string; text: string }[] = [
    { title: "Financial statements", text: said(`To receive and adopt ${fsWords(v)}.`, `${mode === "lieu" ? "RESOLVED THAT" : "It was resolved that"} ${fsWords(v)}, be received and adopted.`) },
  ];
  if (v.fees === "yes") items.push({ title: "Directors' fees", text: said("To approve the Directors' fees and other remuneration for the financial year, if any.", `${mode === "lieu" ? "RESOLVED THAT" : "It was resolved that"} the Directors' fees and other remuneration for the financial year, if any, be approved.`) });
  if (num(v.dividend)) items.push({ title: "Dividend", text: said(`To declare a dividend of S$${v.dividend.trim()} per share for the financial year, as recommended by the Directors.`, `${mode === "lieu" ? "RESOLVED THAT" : "It was resolved that"} a dividend of S$${v.dividend.trim()} per share for the financial year, as recommended by the Directors, be declared.`) });
  if (audited(v)) items.push({ title: "Auditor", text: said(`To re-appoint ${or(v.auditor)} as auditor of the Company and to authorise the Directors to fix their remuneration.`, `${mode === "lieu" ? "RESOLVED THAT" : "It was resolved that"} ${or(v.auditor)}, having expressed their willingness to continue in office, be re-appointed as auditor of the Company and that the Directors be authorised to fix their remuneration.`) });
  items.push({ title: "Re-election of Directors", text: said(reelectText(v, true), `${mode === "lieu" ? "RESOLVED THAT" : "It was resolved that"} ${reelectText(v, false)}`) });
  if (mode !== "lieu") items.push({ title: "Any other business", text: said("To transact any other business which may properly be transacted at an Annual General Meeting.", "No other business was brought forward at the meeting.") });
  return items;
}

/* ── The documents ──────────────────────────────────────────────────── */

const agmDriw: DocDef = {
  id: "agm-directors",
  n: 1,
  group: "A",
  title: "Directors' resolutions – financial statements and AGM",
  about: "Approves the financial statements, any dividend and the auditor, and convenes the AGM.",
  signs: "All the directors",
  inputs: (c) => agmInputs(c, { meeting: true }),
  defaults: agmDefaults,
  checks: agmChecks,
  build: (c, v) => {
    const two = directorsOf(c).length >= 2;
    const res: Block[] = [
      { t: "res", n: "1", title: "Financial statements", text: [`RESOLVED THAT ${fsWords(v)}, be and are hereby approved for submission to the members.`, `RESOLVED FURTHER THAT ${two ? "any two Directors" : "the Director"} be and ${two ? "are" : "is"} hereby authorised to sign the Directors' Statement and the statement of financial position for and on behalf of the Board.`] },
    ];
    let k = 2;
    res.push({ t: "res", n: String(k++), title: "Dividend", text: [num(v.dividend) ? `RESOLVED THAT a dividend of S$${v.dividend.trim()} per share for the financial year ended ${longDate(v.fyEnd)} be recommended to the members for approval.` : `RESOLVED THAT no dividend be recommended for the financial year ended ${longDate(v.fyEnd)}.`] });
    if (audited(v)) res.push({ t: "res", n: String(k++), title: "Auditor", text: [`RESOLVED THAT the retiring auditor, ${or(v.auditor)}, having expressed their willingness to continue in office, be recommended to the members for re-appointment.`] });
    res.push({
      t: "res",
      n: String(k++),
      title: "Annual General Meeting",
      text: [`RESOLVED THAT the Annual General Meeting of the Company be convened and held on ${longDate(v.agmDate)}${v.agmTime?.trim() ? ` at ${v.agmTime.trim()}` : ""} at ${or(v.venue)}, or on such other date as the Directors may decide, and that any Director or the Company Secretary be and is hereby authorised to issue the notice of the meeting.`],
    });
    return { title: "Directors' resolutions in writing", file: fileName(c, "Directors' resolutions - FS and AGM", v.fyEnd), company: companyOf(c, agmExtra(v)), pages: [{ blocks: [...driwHead(c), ...res, driwSign(c)] }] };
  },
};

const agmNotice: DocDef = {
  id: "agm-notice",
  n: 2,
  group: "A",
  title: "Notice of Annual General Meeting",
  about: "The notice to the members with the agenda.",
  signs: "A director or the secretary, by order of the Board",
  inputs: (c) => agmInputs(c, { meeting: true, notice: true }),
  defaults: agmDefaults,
  checks: agmChecks,
  build: (c, v) => {
    const items = agmItems(v, "notice");
    const by = v.byOrder?.trim() || BLANK;
    const cap = by === secretaryOf(c) ? "Company Secretary" : "Director";
    return {
      title: "Notice of Annual General Meeting",
      file: fileName(c, "Notice of AGM", v.fyEnd),
      company: companyOf(c, agmExtra(v)),
      pages: [
        {
          blocks: [
            { t: "title", text: "NOTICE OF ANNUAL GENERAL MEETING" },
            { t: "p", text: `NOTICE IS HEREBY GIVEN that the Annual General Meeting of the Company will be held at ${or(v.venue)} on ${longDate(v.agmDate)}${v.agmTime?.trim() ? ` at ${v.agmTime.trim()}` : ` at ${SHORT_BLANK}`} for the following purposes:` },
            ...items.map((x, i): Block => ({ t: "res", n: String(i + 1), title: x.title, text: [x.text] })),
            { t: "p", text: "By Order of the Board" },
            { t: "sign", signers: [{ name: by, cap }], date: true },
            { t: "h", text: "Notes" },
            {
              t: "items",
              items: [
                "A member entitled to attend and vote at the meeting may appoint a proxy to attend and vote in his or her place. A proxy need not be a member of the Company.",
                "The instrument appointing a proxy must be in writing and deposited at the registered office of the Company not less than 48 hours before the time of the meeting, or such other period as the Constitution of the Company provides.",
                "A member which is a corporation may, by resolution of its directors or other governing body, authorise a person to act as its representative at the meeting.",
              ],
            },
          ],
        },
      ],
    };
  },
};

const agmShorter: DocDef = {
  id: "agm-shorter-notice",
  n: 3,
  group: "A",
  title: "Consent to shorter notice",
  about: "All the members agree to hold the AGM on less than 14 days' notice (s 177(3)(a)).",
  signs: "Every member",
  inputs: () => [
    { key: "fyEnd", label: "Financial year ended", kind: "date" },
    { key: "agmDate", label: "AGM date", kind: "date" },
  ],
  defaults: agmDefaults,
  checks: (c) => (holdersOf(c).length ? [] : ["No shareholders on the People page: the signature lines are left blank."]),
  build: (c, v) => ({
    title: "Consent to shorter notice",
    file: fileName(c, "Consent to shorter notice", v.fyEnd),
    company: companyOf(c, agmExtra(v)),
    pages: [
      {
        blocks: [
          { t: "title", text: "CONSENT TO SHORTER NOTICE OF ANNUAL GENERAL MEETING" },
          {
            t: "p",
            text: `${holdersOf(c).length === 1 ? "I, the undersigned, being the sole member" : "We, the undersigned, being all the members"} of the Company having a right to attend and vote at the Annual General Meeting of the Company to be held on ${longDate(v.agmDate)}, hereby agree, pursuant to section 177(3)(a) of the Companies Act 1967, to the meeting being held, and to the resolutions set out in the notice of the meeting being proposed, notwithstanding that shorter notice than that required by the Companies Act 1967 or the Constitution of the Company has been given.`,
          },
          { t: "sign", signers: memberSigners(c), date: true },
        ],
      },
    ],
  }),
};

const agmMinutes: DocDef = {
  id: "agm-minutes",
  n: 4,
  group: "A",
  title: "Minutes of the Annual General Meeting",
  about: "The record of the meeting, signed by the chairman.",
  signs: "The chairman",
  inputs: (c) => agmInputs(c, { meeting: true, chair: true }),
  defaults: agmDefaults,
  checks: agmChecks,
  build: (c, v) => {
    const chair = v.chair?.trim() || BLANK;
    const present = holdersOf(c).map((h) => [h.name, isCorporate(h.name) ? "Member (by its authorised representative)" : "Member"]);
    return {
      title: "Minutes of the Annual General Meeting",
      file: fileName(c, "Minutes of AGM", v.fyEnd),
      company: companyOf(c, agmExtra(v)),
      pages: [
        {
          blocks: [
            { t: "title", text: "MINUTES OF THE ANNUAL GENERAL MEETING" },
            { t: "lines", rows: [["Date", longDate(v.agmDate)], ["Time", or(v.agmTime, SHORT_BLANK)], ["Venue", or(v.venue)]] },
            { t: "h", text: "Present" },
            present.length ? { t: "table", columns: ["Name", "Capacity"], rows: present } : { t: "p", text: BLANK },
            { t: "res", n: "", title: "Chairman", text: [`${chair} was appointed Chairman of the meeting.`] },
            { t: "res", n: "", title: "Quorum and notice", text: ["The Chairman noted that a quorum was present and that the notice convening the meeting had been given, or that the members had agreed to the meeting being held at shorter notice. The notice was taken as read. The Chairman called the meeting to order."] },
            ...agmItems(v, "minutes").map((x, i): Block => ({ t: "res", n: String(i + 1), title: x.title, text: [x.text] })),
            { t: "res", n: "", title: "Close", text: ["There being no other business, the meeting ended with a vote of thanks to the Chairman."] },
            { t: "p", text: "Confirmed as a true record of the proceedings," },
            { t: "sign", signers: [{ name: chair, cap: "Chairman" }], date: true },
          ],
        },
      ],
    };
  },
};

const agmInLieu: DocDef = {
  id: "agm-in-lieu",
  n: 4,
  group: "A",
  title: "Members' resolutions in lieu of AGM",
  about: "For a private company that need not hold an AGM (s 175A): the members pass the AGM business in writing (s 184A).",
  signs: "Members holding a majority of the votes (all of them, ideally)",
  inputs: (c) => agmInputs(c),
  defaults: agmDefaults,
  checks: (c, v) => [
    ...agmChecks(c, v).filter((x) => !x.startsWith("This file is marked")),
    "Use this only if the company need not hold an AGM for the year (s 175A(1)): a resolution to dispense with AGMs is in force, or the financial statements were sent to the members in time under s 203(1).",
  ],
  build: (c, v) => ({
    title: "Members' resolutions in writing in lieu of AGM",
    file: fileName(c, "Members' resolutions in lieu of AGM", v.fyEnd),
    company: companyOf(c, agmExtra(v)),
    pages: [
      {
        blocks: [
          { t: "title", text: "MEMBERS' RESOLUTIONS IN WRITING IN LIEU OF AN ANNUAL GENERAL MEETING" },
          {
            t: "p",
            text: `Pursuant to section 184A of the Companies Act 1967 and the Constitution of the Company, ${holdersOf(c).length === 1 ? "I, the undersigned, being the sole member" : "we, the undersigned, being the members"} of the Company entitled to vote, hereby pass the following resolutions as ordinary resolutions in writing, in lieu of an Annual General Meeting for the financial year ended ${longDate(v.fyEnd)}:`,
          },
          ...agmItems(v, "lieu").map((x, i): Block => ({ t: "res", n: String(i + 1), title: x.title, text: [x.text] })),
          { t: "sign", signers: memberSigners(c), date: true },
        ],
      },
    ],
  }),
};

const annualReturn: DocDef = {
  id: "annual-return",
  n: 5,
  group: "A",
  title: "Annual return declaration",
  about: "The directors' declaration kept for the annual return.",
  signs: "All the directors",
  inputs: () => [
    { key: "fyEnd", label: "Financial year ended", kind: "date" },
    { key: "audit", label: "Financial statements", kind: "select", options: AUDIT },
    {
      key: "how",
      label: "Financial statements were",
      kind: "select",
      options: [
        ["agm", "Laid before the members at the AGM"],
        ["sent", "Sent to the members (no AGM held)"],
      ],
    },
    { key: "agmDate", label: "AGM date, or date sent to members", kind: "date" },
  ],
  defaults: (c, today) => ({ ...agmDefaults(c, today), how: c.data.rules?.noAgm ? "sent" : "agm" }),
  checks: (c) => {
    const out: string[] = [];
    if (holdersOf(c).length > 50) out.push("More than 50 members on the file: item (ii) does not apply as written.");
    if (/public/i.test(c.companyType ?? "")) out.push("This declaration is for a private company.");
    return out;
  },
  build: (c, v) => ({
    title: "Annual return declaration",
    file: fileName(c, "Annual return declaration", v.fyEnd),
    company: companyOf(c, agmExtra(v)),
    pages: [
      {
        blocks: [
          { t: "title", text: "PRIVATE COMPANY – ANNUAL RETURN DECLARATION" },
          { t: "p", text: `${directorsOf(c).length === 1 ? "I, the Director" : "We, the Directors"} of the Company, hereby declare that:` },
          {
            t: "items",
            items: [
              "the information in the annual return lodged with ACRA is up to date, accurate and complete, and has been prepared in accordance with the Companies Act 1967;",
              "the Company is a private company and the number of its members is not more than 50;",
              "the accounting and other records required to be kept by the Company under section 199 of the Companies Act 1967 have been kept;",
              `${audited(v) ? "audited" : "unaudited"} financial statements made up to ${longDate(v.fyEnd)}, which comply with the requirements of the Companies Act 1967, have been ${v.how === "sent" ? `sent to all persons entitled to receive notice of general meetings of the Company on ${longDate(v.agmDate)}` : `laid before the Company at its Annual General Meeting held on ${longDate(v.agmDate)}`};`,
              `as at the date the financial statements for the financial year ended ${longDate(v.fyEnd)} were made up, the Company is able to meet its liabilities as and when they fall due; and`,
              `${directorsOf(c).length === 1 ? "I have" : "we have"} inspected the register of members and confirm that transfers of shares have / have not* been registered since the date of the last annual return.`,
            ],
          },
          { t: "p", text: "* Delete as appropriate.", small: true },
          driwSign(c),
        ],
      },
    ],
  }),
};

/* B. New company */

const firstBoard: DocDef = {
  id: "first-directors",
  n: 6,
  group: "B",
  title: "First directors' resolutions",
  about: "After incorporation: first directors, secretary, registered office, subscriber shares and first financial year end.",
  signs: "All the directors",
  inputs: () => [
    { key: "incorporated", label: "Date of incorporation", kind: "date" },
    { key: "firstFye", label: "First financial year end", kind: "date" },
    { key: "secretary", label: "Secretary", kind: "text" },
    { key: "certFrom", label: "First certificate number", kind: "text" },
  ],
  defaults: (c, today) => {
    const inc = c.incorporated ?? today;
    const [mm, dd] = c.fye.split("-");
    let y = Number(inc.slice(0, 4));
    if (`${y}-${mm}-${dd}` <= inc) y += 1;
    return { incorporated: inc, firstFye: `${y}-${mm}-${dd}`, secretary: secretaryOf(c), certFrom: "001" };
  },
  checks: (c, v) => {
    const out: string[] = [];
    const d = directorsOf(c);
    if (d.length === 1 && d[0].name === v.secretary?.trim()) out.push("The sole director cannot also be the secretary (s 171(1E)).");
    if (!c.registeredOffice) out.push("No registered office on the file.");
    return out;
  },
  build: (c, v) => {
    const d = directorsOf(c);
    const holders = holdersOf(c);
    return {
      title: "First directors' resolutions",
      file: fileName(c, "First directors' resolutions", v.incorporated),
      company: companyOf(c),
      pages: [
        {
          blocks: [
            ...driwHead(c),
            { t: "res", n: "1", title: "Incorporation and Constitution", text: [`NOTED THAT the Company was incorporated in Singapore on ${longDate(v.incorporated)} under the Companies Act 1967 with Unique Entity Number ${or(c.uen, SHORT_BLANK)}. The notice of incorporation and the Constitution of the Company were tabled.`] },
            { t: "res", n: "2", title: d.length === 1 ? "First Director" : "First Directors", text: [`NOTED THAT ${d.length ? andList(d.map((p) => p.name)) : BLANK} ${d.length === 1 ? "was" : "were"} named as the first ${d.length === 1 ? "Director" : "Directors"} of the Company and ${d.length === 1 ? "has" : "have"} consented to act.`] },
            { t: "res", n: "3", title: "Secretary", text: [`RESOLVED THAT ${or(v.secretary)}, having consented to act, be and is hereby appointed as Secretary of the Company with effect from ${longDate(v.incorporated)}.`] },
            { t: "res", n: "4", title: "Registered office", text: [`RESOLVED THAT the registered office of the Company be situated at ${or(c.registeredOffice)}.`] },
            {
              t: "res",
              n: "5",
              title: "Subscriber shares",
              text: [`RESOLVED THAT the subscribers to the Constitution be entered in the register of members in respect of the shares subscribed by them, fully paid in cash, as follows, and that share certificates numbered from ${or(v.certFrom, "001")} be issued to them and signed in accordance with the Constitution:`],
            },
            holders.length ? { t: "table", columns: ["Name of subscriber", "Number of shares"], rows: holders.map((h) => [h.name, `${count(h.shares)} ${h.class ?? shareClass(c)}`]) } : { t: "table", columns: ["Name of subscriber", "Number of shares"], rows: [[BLANK, SHORT_BLANK]] },
            { t: "res", n: "6", title: "Financial year end", text: [`RESOLVED THAT the first financial year of the Company end on ${longDate(v.firstFye)}.`] },
            lodge("7"),
            driwSign(c),
          ],
        },
      ],
    };
  },
};

const holderInputs = (c: CosecCompany, label = "Shareholder"): Input[] => [
  { key: "holder", label, kind: holdersOf(c).length ? "select" : "text", options: holdersOf(c).map((h) => [h.name, h.name]) },
  { key: "shares", label: "Number of shares", kind: "number" },
  { key: "cls", label: "Class", kind: "text" },
];
const holderDefaults = (c: CosecCompany, today: string): Values => {
  const h = holdersOf(c)[0];
  return { holder: h?.name ?? "", shares: h ? String(h.shares) : "", cls: h?.class ?? shareClass(c), date: c.incorporated ?? today };
};

const shareApplication: DocDef = {
  id: "share-application",
  n: 7,
  group: "B",
  title: "Application for shares",
  about: "One per subscriber or allottee. The address is left blank.",
  signs: "The applicant",
  inputs: (c) => [...holderInputs(c, "Applicant"), { key: "date", label: "Date", kind: "date" }],
  defaults: holderDefaults,
  build: (c, v) => {
    const n = num(v.shares);
    const who = or(v.holder);
    return {
      title: "Application for shares",
      file: fileName(c, `Application for shares - ${who}`, v.date),
      company: companyOf(c),
      pages: [
        {
          blocks: [
            { t: "title", text: "APPLICATION FOR SHARES" },
            { t: "lines", rows: [["To", "The Directors of the Company"]] },
            {
              t: "p",
              text: `${isCorporate(who) ? "We" : "I"}, ${who}, of ${BLANK}${BLANK}, hereby apply for ${n ? count(n) : SHORT_BLANK} ${or(v.cls, "Ordinary").toLowerCase()} ${shareWord(n)} in the capital of the Company, and authorise the Directors to enter ${isCorporate(who) ? "our" : "my"} name in the register of members in respect of those shares. ${isCorporate(who) ? "We" : "I"} agree to hold the shares subject to the Constitution of the Company.`,
            },
            { t: "sign", signers: [isCorporate(who) ? { name: who, cap: "Authorised signatory" } : { name: who, cap: "Applicant" }], date: true },
          ],
        },
      ],
    };
  },
};

const personParticulars = (name: string, nationality?: string): Block => ({
  t: "lines",
  rows: [
    ["Full name", name],
    ["Residential address", BLANK + BLANK],
    ["NRIC / FIN / Passport no.", BLANK],
    ["Nationality", nationality || BLANK],
    ["Date of birth", BLANK],
    ["Email", BLANK],
    ["Mobile no.", BLANK],
  ],
});
const personInputs = (c: CosecCompany, role: "director" | "secretary"): Input[] => [
  { key: "person", label: role === "director" ? "Director" : "Secretary", kind: "text", hint: "Type the name, or pick from the people on the file." },
  { key: "from", label: "With effect from", kind: "date" },
];
const nationalityOf = (c: CosecCompany, name: string) => (c.data.people ?? []).find((p) => p.name === name)?.nationality;

const form45: DocDef = {
  id: "consent-director",
  n: 8,
  group: "B",
  title: "Consent to act as director (Form 45)",
  about: "Signed consent and statement of non-disqualification, kept at the registered office (s 173C).",
  signs: "The director",
  inputs: (c) => personInputs(c, "director"),
  defaults: (c, today) => ({ person: directorsOf(c)[0]?.name ?? "", from: today }),
  build: (c, v) => {
    const who = or(v.person);
    return {
      title: "Consent to act as director",
      file: fileName(c, `Consent to act as director - ${who}`, v.from),
      company: companyOf(c),
      pages: [
        {
          blocks: [
            { t: "title", text: "CONSENT TO ACT AS DIRECTOR AND STATEMENT OF NON-DISQUALIFICATION" },
            { t: "p", text: "Companies Act 1967, sections 145 and 173C", center: true, small: true },
            { t: "p", text: `I, the undersigned, hereby consent to act as a Director of the Company with effect from ${longDate(v.from)}, and declare that:` },
            {
              t: "items",
              items: [
                "I am a natural person who has attained the age of 18 years and I am otherwise of full legal capacity;",
                "I am not an undischarged bankrupt, in Singapore or elsewhere (or, if I am, I have the permission of the Court or the written permission of the Official Assignee to act as a director under section 148 of the Companies Act 1967);",
                "I am not subject to any disqualification order, and I am not otherwise disqualified from acting as a director, under the Companies Act 1967 or under any other written law; and",
                "I am aware of my duties, responsibilities and liabilities as a director under the Companies Act 1967 and at common law, including the duties to act honestly and with reasonable diligence in the interests of the Company, to avoid conflicts of interest, to use the powers and assets of the Company for proper purposes, and to ensure that the Company complies with its obligations under the Companies Act 1967, and I undertake to abide by them.",
              ],
            },
            { t: "p", text: "I confirm that the above statements are true. I am aware that it is an offence to give information that I know to be false." },
            personParticulars(who, nationalityOf(c, who)),
            { t: "sign", signers: [{ name: who, cap: "Director" }], date: true },
          ],
        },
      ],
    };
  },
};

const form45b: DocDef = {
  id: "consent-secretary",
  n: 9,
  group: "B",
  title: "Consent to act as secretary (Form 45B)",
  about: "Signed consent of the secretary, kept at the registered office (s 171, s 173C). For a private company.",
  signs: "The secretary",
  inputs: (c) => personInputs(c, "secretary"),
  defaults: (c, today) => ({ person: secretaryOf(c), from: today }),
  checks: (c, v) => {
    const d = directorsOf(c);
    const out = /public/i.test(c.companyType ?? "") ? ["Public company: the secretary must also meet the qualifications in s 171(1AA). This form is for a private company."] : [];
    if (d.length === 1 && d[0].name === v.person?.trim()) out.push("The sole director cannot also be the secretary (s 171(1E)).");
    return out;
  },
  build: (c, v) => {
    const who = or(v.person);
    return {
      title: "Consent to act as secretary",
      file: fileName(c, `Consent to act as secretary - ${who}`, v.from),
      company: companyOf(c),
      pages: [
        {
          blocks: [
            { t: "title", text: "CONSENT TO ACT AS SECRETARY" },
            { t: "p", text: "Companies Act 1967, sections 171 and 173C", center: true, small: true },
            { t: "p", text: `I, the undersigned, hereby consent to act as Secretary of the Company with effect from ${longDate(v.from)}, and declare that:` },
            {
              t: "items",
              items: [
                "I am a natural person and my principal or only place of residence is in Singapore;",
                "I am not debarred under section 155B of the Companies Act 1967 from acting as secretary of the Company;",
                "I am not the sole Director of the Company; and",
                "I have the knowledge and experience to discharge the functions of secretary of the Company.",
              ],
            },
            personParticulars(who, nationalityOf(c, who)),
            { t: "sign", signers: [{ name: who, cap: "Secretary" }], date: true },
          ],
        },
      ],
    };
  },
};

const PARTICULARS_PERSON = [
  "full name",
  "aliases, if any",
  "residential address",
  "nationality",
  "identity card number or passport number",
  "date of birth",
  "date on which the individual became a controller of the Company",
];
const PARTICULARS_ENTITY = [
  "name",
  "unique entity number issued by the Registrar, if any",
  "address of registered office",
  "legal form",
  "jurisdiction and statute under which it is formed or incorporated",
  "name of the corporate entity register of that jurisdiction, if applicable",
  "identification or registration number on that register, if applicable",
  "date on which it became a controller of the Company",
];
const blanks = (list: string[]): Block => ({ t: "lines", rows: list.map((x) => [x.charAt(0).toUpperCase() + x.slice(1), BLANK]) });

const controllerNotice: DocDef = {
  id: "controller-notice",
  n: 10,
  group: "B",
  title: "Notice to registrable controller",
  about: "Asks a person who may control the company for their particulars within 30 days (s 386AG(2)(a), s 386AH(1)).",
  signs: "A director or the secretary, for the Company",
  inputs: (c) => [
    { key: "to", label: "To", kind: "text", hint: "The person or company the notice is sent to." },
    { key: "date", label: "Date of notice", kind: "date" },
    { key: "replyTo", label: "Reply to (name)", kind: "text", hint: "e.g. the Company Secretary." },
    { key: "replyEmail", label: "Reply to (email)", kind: "text" },
    { key: "signer", label: "Signed by", kind: "select", options: [...directorsOf(c).map((p) => [p.name, `${p.name} (Director)`] as [string, string]), ...(secretaryOf(c) ? [[secretaryOf(c), `${secretaryOf(c)} (Secretary)`] as [string, string]] : [])] },
  ],
  defaults: (c, today) => ({ to: holdersOf(c)[0]?.name ?? "", date: today, replyTo: "the Company Secretary", replyEmail: "", signer: secretaryOf(c) || directorsOf(c)[0]?.name || "" }),
  build: (c, v) => {
    const to = or(v.to);
    return {
      title: "Notice to registrable controller",
      file: fileName(c, `Notice to registrable controller - ${to}`, v.date),
      company: companyOf(c),
      pages: [
        {
          blocks: [
            { t: "title", text: "NOTICE UNDER SECTION 386AG(2)(a) OF THE COMPANIES ACT 1967" },
            { t: "lines", rows: [["Date of notice", longDate(v.date)], ["To", to]] },
            { t: "p", text: `We know or have reasonable grounds to believe that you are a registrable controller of ${c.name} (the "Company").` },
            { t: "p", text: `This notice is sent under section 386AH(1) of the Companies Act 1967 and requires you to provide the information below within 30 days after the date of this notice. Please reply to ${or(v.replyTo)}${v.replyEmail?.trim() ? ` at ${v.replyEmail.trim()}` : ""}.` },
            { t: "res", n: "1", title: "Are you a registrable controller of the Company?", text: ["Your reply: Yes / No*", "If yes and you are an individual, please give the particulars in (a). If yes and you are a legal entity, please give the particulars in (b)."] },
            { t: "p", text: "(a) Individual", bold: true },
            blanks(PARTICULARS_PERSON),
            { t: "p", text: "(b) Legal entity", bold: true },
            blanks(PARTICULARS_ENTITY),
            { t: "res", n: "2", title: "Do you know or have reasonable grounds to believe that any other person is a registrable controller of the Company, or is likely to know who is?", text: ["Your reply: Yes / No*", "If yes, please give that person's name and contact details, and as many of the particulars above as you know:"] },
            { t: "lines", rows: [["Name", BLANK], ["Contact details", BLANK], ["Particulars known", BLANK + BLANK]] },
            { t: "p", text: "* Delete as appropriate.", small: true },
            { t: "p", text: `For and on behalf of ${c.name}` },
            { t: "sign", signers: [{ name: or(v.signer), cap: v.signer === secretaryOf(c) ? "Company Secretary" : "Director" }] },
          ],
        },
      ],
    };
  },
};

const controllerRegister: DocDef = {
  id: "controller-register",
  n: 11,
  group: "B",
  title: "Register of registrable controllers",
  about: "From the Registers page. Addresses, ID numbers and dates of birth are left blank to fill in by hand.",
  signs: "No signature",
  inputs: () => [{ key: "asAt", label: "As at", kind: "date" }],
  defaults: (_c, today) => ({ asAt: today }),
  checks: (c) => ((c.data.controllers ?? []).length ? [] : ["No controller on the Registers page yet: the register prints with one blank row."]),
  build: (c, v) => {
    const rows = (c.data.controllers ?? []).map((x) => [x.name, x.kind, x.nature ?? "", longDate(x.since, ""), longDate(x.ceased, ""), "", "", ""]);
    return {
      title: "Register of registrable controllers",
      file: fileName(c, "Register of registrable controllers", v.asAt),
      company: companyOf(c, [`As at ${longDate(v.asAt)}`]),
      pages: [
        {
          blocks: [
            { t: "title", text: "REGISTER OF REGISTRABLE CONTROLLERS" },
            { t: "p", text: "Companies Act 1967, section 386AF", center: true, small: true },
            { t: "table", columns: ["Name", "Type", "Nature of control", "Became a controller", "Ceased", "Address / registered office", "ID / registration no.", "Date of birth / legal form"], rows: rows.length ? rows : [["", "", "", "", "", "", "", ""]] },
            { t: "p", text: "The last three columns are completed by hand from the controllers' replies and are not kept on the dashboard.", small: true },
          ],
        },
      ],
    };
  },
};

const shareCert: DocDef = {
  id: "share-certificate",
  n: 12,
  group: "B",
  title: "Share certificate",
  about: "One per holder. The holder's address is left blank.",
  signs: "A director and the secretary (or two directors)",
  inputs: (c) => [...holderInputs(c, "Holder"), { key: "cert", label: "Certificate no.", kind: "text" }, { key: "date", label: "Date issued", kind: "date" }],
  defaults: (c, today) => ({ ...holderDefaults(c, today), cert: "001" }),
  build: (c, v) => {
    const n = num(v.shares);
    const cls = or(v.cls, "Ordinary");
    const d = directorsOf(c);
    const sec = secretaryOf(c);
    const signers: Signer[] = [{ name: d[0]?.name ?? BLANK, cap: "Director" }, sec ? { name: sec, cap: "Secretary" } : { name: d[1]?.name ?? BLANK, cap: "Director" }];
    return {
      title: "Share certificate",
      file: fileName(c, `Share certificate ${or(v.cert, "")} - ${or(v.holder, "")}`.replace(/\s+-\s*$/, ""), v.date),
      company: companyOf(c, [`Registered office: ${or(c.registeredOffice)}`]),
      pages: [
        {
          blocks: [
            { t: "lines", rows: [["Certificate no.", or(v.cert, SHORT_BLANK)], ["Number of shares", `${n ? count(n) : SHORT_BLANK} ${cls}`]] },
            { t: "title", text: "SHARE CERTIFICATE" },
            {
              t: "p",
              center: true,
              text: `This is to certify that ${or(v.holder)}, of ${BLANK}${BLANK}, is the registered holder of ${n ? count(n) : SHORT_BLANK} fully paid ${cls.toLowerCase()} ${shareWord(n)} in the capital of ${c.name}, subject to the Constitution of the Company.`,
            },
            { t: "p", center: true, text: `Given on ${longDate(v.date)}.` },
            { t: "sign", signers },
            { t: "p", small: true, center: true, text: "No transfer of any of the shares comprised in this certificate will be registered unless accompanied by this certificate." },
          ],
        },
      ],
    };
  },
};

/* C. Taking over as secretary */

const appointSecretary: DocDef = {
  id: "appoint-secretary",
  n: 13,
  group: "C",
  title: "Directors' resolution – appointment of secretary",
  about: "Appoints the new secretary (and records the outgoing one), with authority to file with ACRA. Send with the consent to act as secretary.",
  signs: "All the directors",
  inputs: (c) => [
    { key: "person", label: "New secretary", kind: "text" },
    { key: "from", label: "With effect from", kind: "date", hint: "Blank: 'with immediate effect'." },
    { key: "outgoing", label: "Outgoing secretary (optional)", kind: "select", options: [["", "None"], ...current(c.data.people).filter((p) => /secretary/i.test(p.role)).map((p) => [p.name, p.name] as [string, string])] },
  ],
  defaults: () => ({ person: "", from: "", outgoing: "" }),
  checks: (c, v) => {
    const d = directorsOf(c);
    return d.length === 1 && d[0].name === v.person?.trim() ? ["The sole director cannot also be the secretary (s 171(1E))."] : [];
  },
  build: (c, v) => {
    const when = v.from ? `with effect from ${longDate(v.from)}` : "with immediate effect";
    const res: Block[] = [];
    let k = 1;
    if (v.outgoing?.trim()) res.push({ t: "res", n: String(k++), title: "Cessation of secretary", text: [`NOTED THAT ${v.outgoing.trim()} ceases to be Secretary of the Company ${when}.`] });
    res.push({ t: "res", n: String(k++), title: "Appointment of secretary", text: [`RESOLVED THAT ${or(v.person)}, having consented to act, be and is hereby appointed as Secretary of the Company ${when}.`] });
    res.push(lodge(String(k++)));
    return { title: "Directors' resolutions in writing", file: fileName(c, "Directors' resolution - appointment of secretary", v.from), company: companyOf(c), pages: [{ blocks: [...driwHead(c), ...res, driwSign(c)] }] };
  },
};

/* D. Changes during the year */

const appointDirector: DocDef = {
  id: "appoint-director",
  n: 15,
  group: "D",
  title: "Directors' resolution – appointment of director",
  about: "Appoints a new director under the Constitution. Send with the consent to act as director.",
  signs: "All the current directors",
  inputs: () => [
    { key: "person", label: "New director", kind: "text" },
    { key: "from", label: "With effect from", kind: "date", hint: "Blank: 'with immediate effect'." },
  ],
  defaults: () => ({ person: "", from: "" }),
  checks: () => ["Check the Constitution allows the directors to appoint a director (most do, until the next AGM); if not, use a members' resolution."],
  build: (c, v) => ({
    title: "Directors' resolutions in writing",
    file: fileName(c, `Directors' resolution - appointment of director - ${or(v.person, "")}`.replace(/\s+-\s*$/, ""), v.from),
    company: companyOf(c),
    pages: [
      {
        blocks: [
          ...driwHead(c),
          { t: "res", n: "1", title: "Appointment of director", text: [`RESOLVED THAT ${or(v.person)}, having consented to act and having confirmed that ${isCorporate(v.person ?? "") ? "it is" : "he or she is"} not disqualified from acting as a director, be and is hereby appointed as a Director of the Company ${v.from ? `with effect from ${longDate(v.from)}` : "with immediate effect"}.`] },
          lodge("2"),
          driwSign(c),
        ],
      },
    ],
  }),
};

const ceaseDirector: DocDef = {
  id: "director-resignation",
  n: 16,
  group: "D",
  title: "Directors' resolution – resignation of director",
  about: "Notes a director's resignation. A resignation needs no acceptance (s 145(4B)).",
  signs: "The remaining directors",
  inputs: (c) => [
    { key: "person", label: "Director resigning", kind: directorsOf(c).length ? "select" : "text", options: directorsOf(c).map((p) => [p.name, p.name]) },
    { key: "letter", label: "Date of resignation letter", kind: "date" },
    { key: "from", label: "With effect from", kind: "date" },
  ],
  defaults: (c, today) => ({ person: directorsOf(c)[0]?.name ?? "", letter: today, from: today }),
  checks: (c, v) => {
    const rest = directorsOf(c).filter((p) => p.name !== v.person);
    if (!rest.length) return ["No director would remain. A director must not resign unless at least one director ordinarily resident in Singapore remains (s 145(5))."];
    if (rest.every((p) => p.resident === false)) return ["None of the remaining directors is marked ordinarily resident in Singapore: the resignation would be invalid (s 145(5))."];
    if (!rest.some((p) => p.resident)) return ["Check that a remaining director is ordinarily resident in Singapore (s 145(5)); the file does not say."];
    return [];
  },
  build: (c, v) => {
    /* the remaining directors pass it; the one leaving does not sign */
    const rest = directorsOf(c).filter((p) => p.name !== v.person?.trim());
    const board: CosecCompany = rest.length ? { ...c, data: { ...c.data, people: rest } } : c;
    return {
      title: "Directors' resolutions in writing",
      file: fileName(c, `Directors' resolution - resignation of director - ${or(v.person, "")}`.replace(/\s+-\s*$/, ""), v.from),
      company: companyOf(c),
      pages: [
        {
          blocks: [
            ...driwHead(board, board !== c),
            { t: "res", n: "1", title: "Resignation of director", text: [`NOTED THAT ${or(v.person)} has, by letter dated ${longDate(v.letter)}, resigned as a Director of the Company with effect from ${longDate(v.from)}.`, `RESOLVED THAT the Board records its thanks to ${or(v.person)} for the services rendered to the Company.`] },
            lodge("2"),
            driwSign(board),
          ],
        },
      ],
    };
  },
};

const resignationLetter: DocDef = {
  id: "resignation-letter",
  n: 16,
  group: "D",
  title: "Resignation letter (director)",
  about: "The director's written notice of resignation (s 145(4A)).",
  signs: "The director resigning",
  inputs: (c) => [
    { key: "person", label: "Director resigning", kind: directorsOf(c).length ? "select" : "text", options: directorsOf(c).map((p) => [p.name, p.name]) },
    { key: "letter", label: "Date of letter", kind: "date" },
    { key: "from", label: "With effect from", kind: "date" },
    { key: "noclaim", label: "Include 'no claims against the Company'?", kind: "select", options: YESNO },
  ],
  defaults: (c, today) => ({ person: directorsOf(c)[0]?.name ?? "", letter: today, from: today, noclaim: "yes" }),
  checks: (c, v) => ceaseDirector.checks!(c, v),
  build: (c, v) => ({
    title: "Resignation letter",
    file: fileName(c, `Resignation letter - ${or(v.person, "")}`.replace(/\s+-\s*$/, ""), v.letter),
    company: { name: c.name, uen: c.uen },
    pages: [
      {
        header: "none",
        blocks: [
          { t: "p", text: longDate(v.letter) },
          { t: "p", text: `The Board of Directors\n${c.name}\n${or(c.registeredOffice)}` },
          { t: "p", text: "Dear Directors," },
          { t: "p", text: "RESIGNATION AS DIRECTOR", bold: true },
          { t: "p", text: `I hereby give notice of my resignation as a Director of ${c.name}${c.uen ? ` (UEN ${c.uen})` : ""} with effect from ${longDate(v.from)}.` },
          ...(v.noclaim === "no" ? [] : [{ t: "p" as const, text: "I confirm that I have no claim of any kind against the Company, whether for compensation for loss of office or otherwise." }]),
          { t: "p", text: "Yours faithfully," },
          { t: "sign", signers: [{ name: or(v.person), cap: "Director" }] },
        ],
      },
    ],
  }),
};

const allotInputs = (): Input[] => [
  { key: "allottee", label: "Allottee", kind: "text", hint: "New or existing shareholder." },
  { key: "shares", label: "Number of shares", kind: "number" },
  { key: "cls", label: "Class", kind: "text" },
  { key: "price", label: "Issue price per share", kind: "text", hint: "e.g. 1.00" },
  { key: "currency", label: "Currency", kind: "text" },
  { key: "cert", label: "Share certificate no. (optional)", kind: "text" },
];
const allotDefaults = (c: CosecCompany): Values => ({ allottee: "", shares: "", cls: shareClass(c), price: "", currency: c.data.shares?.currency ?? "SGD", cert: "" });
/** "50,000 ordinary shares in the capital of the Company" and "to X at SGD 2.00 per share, payable in cash". */
const allotShares = (v: Values) => {
  const n = num(v.shares);
  return `${n ? count(n) : SHORT_BLANK} ${or(v.cls, "Ordinary").toLowerCase()} ${shareWord(n)} in the capital of the Company`;
};
const allotTo = (v: Values) => `to ${or(v.allottee)} at ${or(v.currency, "SGD")} ${or(v.price, SHORT_BLANK)} per share, payable in cash`;
const allotWords = (v: Values) => `${allotShares(v)} ${allotTo(v)}`;

const allotMembers: DocDef = {
  id: "allotment-members",
  n: 17,
  group: "D",
  title: "Members' resolution – approval to issue shares (s 161)",
  about: "The members' prior approval the directors need before issuing shares (s 161). Ordinary resolution in writing (s 184A).",
  signs: "Members holding a majority of the votes",
  inputs: allotInputs,
  defaults: allotDefaults,
  build: (c, v) => ({
    title: "Members' resolution in writing",
    file: fileName(c, "Members' resolution - issue of shares"),
    company: companyOf(c),
    pages: [
      {
        blocks: [
          { t: "title", text: "MEMBERS' RESOLUTION IN WRITING PURSUANT TO SECTION 184A OF THE COMPANIES ACT 1967" },
          { t: "p", text: `${holdersOf(c).length === 1 ? "I, the undersigned, being the sole member" : "We, the undersigned, being members"} of the Company entitled to vote, hereby pass the following resolution as an ordinary resolution in writing:` },
          { t: "res", n: "1", title: "Authority to issue shares", text: [`RESOLVED THAT, pursuant to section 161 of the Companies Act 1967, approval be and is hereby given to the Directors to allot and issue ${allotWords(v)}, on such terms as the Directors think fit.`] },
          { t: "sign", signers: memberSigners(c), date: true },
        ],
      },
    ],
  }),
};

const allotDirectors: DocDef = {
  id: "allotment-directors",
  n: 17,
  group: "D",
  title: "Directors' resolution – allotment of shares",
  about: "Allots the shares once the members have approved, with the certificate and the ACRA return of allotment.",
  signs: "All the directors",
  inputs: () => [...allotInputs(), { key: "approved", label: "Date of members' approval", kind: "date" }],
  defaults: (c) => ({ ...allotDefaults(c), approved: "" }),
  build: (c, v) => ({
    title: "Directors' resolutions in writing",
    file: fileName(c, `Directors' resolution - allotment of shares - ${or(v.allottee, "")}`.replace(/\s+-\s*$/, "")),
    company: companyOf(c),
    pages: [
      {
        blocks: [
          ...driwHead(c),
          {
            t: "res",
            n: "1",
            title: "Allotment of shares",
            text: [
              `NOTED THAT the members approved the issue of shares under section 161 of the Companies Act 1967 by resolution dated ${longDate(v.approved)}, and that ${or(v.allottee)} has applied for the shares below.`,
              `RESOLVED THAT ${allotShares(v)} be and ${num(v.shares) === 1 ? "is" : "are"} hereby allotted and issued ${allotTo(v)}, and credited as fully paid upon receipt by the Company of the subscription monies.`,
              `RESOLVED FURTHER THAT the name of ${or(v.allottee)} be entered in the register of members in respect of those shares, and that share certificate no. ${or(v.cert, SHORT_BLANK)} be issued and signed in accordance with the Constitution.`,
            ],
          },
          { t: "res", n: "2", title: "Return of allotment", text: ["RESOLVED THAT the Company Secretary, or the Company's corporate service provider, be and is hereby authorised to lodge the return of allotment of shares with ACRA for and on behalf of the Company."] },
          driwSign(c),
        ],
      },
    ],
  }),
};

const transferInputs = (c: CosecCompany): Input[] => [
  { key: "from", label: "Transferor", kind: holdersOf(c).length ? "select" : "text", options: holdersOf(c).map((h) => [h.name, h.name]) },
  { key: "to", label: "Transferee", kind: "text" },
  { key: "shares", label: "Number of shares", kind: "number" },
  { key: "cls", label: "Class", kind: "text" },
  { key: "price", label: "Consideration (total)", kind: "text", hint: "e.g. S$10,000" },
  { key: "date", label: "Date of transfer", kind: "date" },
  { key: "oldCert", label: "Certificate to cancel (optional)", kind: "text" },
  { key: "newCert", label: "New certificate no(s). (optional)", kind: "text" },
];
const transferDefaults = (c: CosecCompany, today: string): Values => ({ from: holdersOf(c)[0]?.name ?? "", to: "", shares: "", cls: shareClass(c), price: "", date: today, oldCert: "", newCert: "" });
const parties = (v: Values) => [v.from?.trim(), v.to?.trim()].filter(Boolean).join(" to ");
const transferChecks = (c: CosecCompany, v: Values) => {
  const h = holdersOf(c).find((x) => x.name === v.from);
  return h && num(v.shares) > h.shares ? [`${v.from} holds ${count(h.shares)} shares on the file, fewer than the ${count(num(v.shares))} being transferred.`] : [];
};

const transferForm: DocDef = {
  id: "transfer-form",
  n: 18,
  group: "D",
  title: "Instrument of transfer (share transfer form)",
  about: "Signed by both sides. Stamp duty is paid on it before the transfer is registered. Addresses are left blank.",
  signs: "The transferor and the transferee",
  inputs: transferInputs,
  defaults: transferDefaults,
  checks: transferChecks,
  build: (c, v) => {
    const n = num(v.shares);
    const party = (name: string, cap: string): Signer => (isCorporate(name) ? { name, cap: `Authorised signatory, ${lc(cap)}` } : { name, cap });
    return {
      title: "Instrument of transfer",
      file: fileName(c, `Share transfer form - ${parties(v)}`, v.date),
      company: companyOf(c),
      pages: [
        {
          blocks: [
            { t: "title", text: "INSTRUMENT OF TRANSFER" },
            {
              t: "p",
              text: `${or(v.from)}, of ${BLANK}${BLANK} (the "Transferor"), in consideration of ${or(v.price)} paid to the Transferor by ${or(v.to)}, of ${BLANK}${BLANK} (the "Transferee"), hereby transfers to the Transferee ${n ? count(n) : SHORT_BLANK} ${or(v.cls, "Ordinary").toLowerCase()} ${shareWord(n)} in ${c.name}, to hold unto the Transferee, subject to the conditions on which the Transferor held them at the time of signing this instrument.`,
            },
            { t: "p", text: "The Transferee hereby agrees to take the shares subject to the same conditions and to the Constitution of the Company." },
            { t: "p", text: `Signed on ${longDate(v.date)}.` },
            { t: "sign", signers: [party(or(v.from), "Transferor"), party(or(v.to), "Transferee")] },
            { t: "p", small: true, text: "Each signature to be witnessed. Witness name, address and signature:" },
            { t: "lines", rows: [["Witness to Transferor", BLANK], ["Witness to Transferee", BLANK]] },
          ],
        },
      ],
    };
  },
};

const transferDirectors: DocDef = {
  id: "transfer-directors",
  n: 18,
  group: "D",
  title: "Directors' resolution – approval of share transfer",
  about: "Approves and registers the transfer once the transfer form is stamped, and issues the new certificate.",
  signs: "All the directors",
  inputs: transferInputs,
  defaults: transferDefaults,
  checks: transferChecks,
  build: (c, v) => {
    const n = num(v.shares);
    return {
      title: "Directors' resolutions in writing",
      file: fileName(c, `Directors' resolution - share transfer - ${parties(v)}`, v.date),
      company: companyOf(c),
      pages: [
        {
          blocks: [
            ...driwHead(c),
            {
              t: "res",
              n: "1",
              title: "Transfer of shares",
              text: [
                `RESOLVED THAT the transfer of ${n ? count(n) : SHORT_BLANK} ${or(v.cls, "Ordinary").toLowerCase()} ${shareWord(n)} in the capital of the Company from ${or(v.from)} to ${or(v.to)}, under an instrument of transfer dated ${longDate(v.date)}, be and is hereby approved and registered, subject to the instrument of transfer being duly stamped.`,
                `RESOLVED FURTHER THAT the register of members be updated accordingly, that share certificate no. ${or(v.oldCert, SHORT_BLANK)} be cancelled, and that new share certificate(s) no. ${or(v.newCert, SHORT_BLANK)} be issued and signed in accordance with the Constitution.`,
              ],
            },
            lodge("2"),
            driwSign(c),
          ],
        },
      ],
    };
  },
};

const changeOffice: DocDef = {
  id: "change-office",
  n: 19,
  group: "D",
  title: "Directors' resolution – change of registered office",
  about: "Moves the registered office. ACRA must be told within 14 days.",
  signs: "All the directors",
  inputs: () => [
    { key: "address", label: "New registered office", kind: "text", full: true },
    { key: "from", label: "With effect from", kind: "date" },
  ],
  defaults: (_c, today) => ({ address: "", from: today }),
  build: (c, v) => ({
    title: "Directors' resolutions in writing",
    file: fileName(c, "Directors' resolution - change of registered office", v.from),
    company: companyOf(c),
    pages: [
      {
        blocks: [
          ...driwHead(c),
          { t: "res", n: "1", title: "Change of registered office", text: [`RESOLVED THAT the registered office of the Company be changed from ${or(c.registeredOffice)} to ${or(v.address)} with effect from ${longDate(v.from)}.`] },
          lodge("2"),
          driwSign(c),
        ],
      },
    ],
  }),
};

const changeName: DocDef = {
  id: "change-name",
  n: 19,
  group: "D",
  title: "Members' special resolution – change of name",
  about: "Special resolution in writing (s 28, s 184A(3): at least 75% of the votes). Reserve the new name with ACRA first.",
  signs: "Members holding at least 75% of the votes",
  inputs: () => [
    { key: "newName", label: "New name", kind: "text", full: true, hint: "As reserved with ACRA, ending 'Pte. Ltd.'" },
    { key: "date", label: "Date", kind: "date" },
  ],
  defaults: (_c, today) => ({ newName: "", date: today }),
  build: (c, v) => ({
    title: "Members' special resolution in writing",
    file: fileName(c, "Special resolution - change of name", v.date),
    company: companyOf(c),
    pages: [
      {
        blocks: [
          { t: "title", text: "MEMBERS' RESOLUTION IN WRITING PURSUANT TO SECTION 184A OF THE COMPANIES ACT 1967" },
          { t: "p", text: `${holdersOf(c).length === 1 ? "I, the undersigned, being the sole member" : "We, the undersigned, being members"} of the Company entitled to vote, hereby pass the following resolution as a SPECIAL RESOLUTION in writing:` },
          { t: "res", n: "1", title: "Change of name (special resolution)", text: [`RESOLVED, AS A SPECIAL RESOLUTION, THAT pursuant to section 28 of the Companies Act 1967, and subject to the approval of the Registrar of Companies, the name of the Company be changed from "${c.name}" to "${or(v.newName)}", and that the name "${c.name}" wherever it appears in the Constitution of the Company be replaced by "${or(v.newName)}".`] },
          { t: "sign", signers: memberSigners(c), date: true },
        ],
      },
    ],
  }),
};

/** In the order of the list sent to the team; a number shared by two papers means they go together. */
export const DOCS: DocDef[] = [agmDriw, agmNotice, agmShorter, agmMinutes, agmInLieu, annualReturn, firstBoard, shareApplication, form45, form45b, controllerNotice, controllerRegister, shareCert, appointSecretary, appointDirector, ceaseDirector, resignationLetter, allotMembers, allotDirectors, transferForm, transferDirectors, changeOffice, changeName];

/** Papers that usually go out together, so the page can suggest the next one. */
export const GOES_WITH: Record<string, string[]> = {
  "agm-directors": ["agm-notice", "agm-shorter-notice", "agm-minutes", "annual-return"],
  "agm-notice": ["agm-shorter-notice", "agm-minutes"],
  "agm-in-lieu": ["agm-directors", "annual-return"],
  "first-directors": ["share-application", "consent-director", "consent-secretary", "controller-notice", "controller-register", "share-certificate"],
  "appoint-secretary": ["consent-secretary", "controller-notice", "controller-register"],
  "appoint-director": ["consent-director"],
  "director-resignation": ["resignation-letter"],
  "resignation-letter": ["director-resignation"],
  "allotment-members": ["allotment-directors", "share-application", "share-certificate"],
  "allotment-directors": ["share-application", "share-certificate"],
  "transfer-form": ["transfer-directors", "share-certificate"],
  "transfer-directors": ["transfer-form", "share-certificate"],
};

export const docById = (id: string) => DOCS.find((d) => d.id === id);

/** The document with the team's values over the defaults. */
export function generate(c: CosecCompany, id: string, values: Values, today: string): GenDoc | null {
  const d = docById(id);
  if (!d) return null;
  return d.build(c, { ...d.defaults(c, today), ...clean(values) });
}

/** Values as typed, trimmed and capped (the page sends them; nothing here is stored). */
export function clean(v: Values): Values {
  const out: Values = {};
  for (const [k, x] of Object.entries(v ?? {})) if (typeof x === "string" && /^[a-zA-Z]{1,20}$/.test(k)) out[k] = x.slice(0, 300).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim();
  return out;
}

/** Every text in a document, for the tests: nothing private may appear. */
export function allText(doc: GenDoc): string {
  const out: string[] = [doc.company.name, doc.company.uen ?? "", ...(doc.company.extra ?? [])];
  for (const p of doc.pages)
    for (const b of p.blocks) {
      if (b.t === "title" || b.t === "h" || b.t === "p") out.push(b.text);
      else if (b.t === "res") out.push(b.title ?? "", ...b.text);
      else if (b.t === "items") out.push(...b.items);
      else if (b.t === "table") out.push(...b.columns, ...b.rows.flat());
      else if (b.t === "sign") out.push(...b.signers.flatMap((s) => [s.name, s.cap]));
      else if (b.t === "lines") out.push(...b.rows.flat());
    }
  return out.join("\n");
}
