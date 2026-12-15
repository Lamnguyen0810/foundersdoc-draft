import type { CosecCompany, CosecPerson, CosecShareholder, ShareClass } from "./types";

/**
 * An ACRA Business Profile (Bizfile) → a new cosec client's file (0366).
 *
 * The client sends their Business Profile (Rachel's quote: "share your ACRA
 * Business Profile with us and we can take it from there"); the team uploads
 * it and the company's details, officers, shareholders, share capital and
 * last AGM / annual return fill themselves in, to check before saving.
 *
 * Reads the PDF's text lines (lib/sign/pdfjs-node pdfLines). Identification
 * numbers and personal addresses are read past and never kept.
 */

const MONTHS: Record<string, string> = { JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06", JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12" };

/** "13 NOV 2025" → "2025-11-13". */
export function acraDate(s: string | undefined): string | undefined {
  const m = /(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/.exec(s ?? "");
  const mm = m ? MONTHS[m[2].toUpperCase()] : undefined;
  return m && mm ? `${m[3]}-${mm}-${m[1].padStart(2, "0")}` : undefined;
}

/** "CK ESOP SPV I PTE. LTD." → "CK ESOP SPV I Pte. Ltd."; "JOHN TAN" → "John Tan". */
export function tidyName(s: string, company = false): string {
  const t = s
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .replace(/\bPte\b/g, "Pte")
    .replace(/\bLtd\b/g, "Ltd")
    .replace(/\bBin\b/g, "bin")
    .replace(/\bBinte\b/g, "binte")
    .replace(/\bS\/O\b/gi, "s/o")
    .replace(/\bD\/O\b/gi, "d/o");
  if (!company) return t;
  /* keep short all-capital words as they were (CK, SPV, ESOP, I, II…) */
  const orig = s.split(/\s+/);
  return t
    .split(/\s+/)
    .map((w, k) => (/^\(?[A-Z]{1,4}\)?$/.test(orig[k] ?? "") && !/^(PTE|LTD)\.?$/.test(orig[k]) ? orig[k] : w))
    .join(" ");
}

export const slugFor = (name: string) =>
  name
    .toLowerCase()
    .replace(/\b(pte|ltd|private|limited)\b\.?/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "client";

const POSITIONS = ["MANAGING DIRECTOR", "ALTERNATE DIRECTOR", "NOMINEE DIRECTOR", "CHIEF EXECUTIVE OFFICER", "DIRECTOR", "SECRETARY", "AUDITOR", "CEO"];
const pos = (p: string) => (p === "CEO" ? "Chief executive officer" : p.charAt(0) + p.slice(1).toLowerCase());

/** "UNITED STATES OF AMERICA DOLLAR" → "USD". Others keep ACRA's words. */
const CURRENCIES: Record<string, string> = { "SINGAPORE DOLLAR": "SGD", "UNITED STATES OF AMERICA DOLLAR": "USD", "EURO": "EUR", "POUND STERLING": "GBP", "HONG KONG DOLLAR": "HKD", "MALAYSIAN RINGGIT": "MYR", "AUSTRALIAN DOLLAR": "AUD", "CHINESE YUAN": "CNY", "JAPANESE YEN": "JPY" };
const currencyCode = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return CURRENCIES[t] ?? (/SINGAPORE DOLLAR/.test(t) ? "SGD" : t);
};
/** The last word(s) of a country, when the Bizfile wraps "UNITED ARAB" / "EMIRATES" onto two lines. */
const COUNTRY_ENDS = /^(EMIRATES|ISLANDS|KINGDOM|STATES|ZEALAND|AFRICA|KONG|ARABIA|REPUBLIC|AMERICA|KOREA|LANKA|RICA|LEONE|MARINO|GUINEA)$/;

/** The words before the first one that holds a digit: the person's name, without their ID. */
const nameBeforeId = (s: string) => {
  const words = s.split(/\s+/);
  const k = words.findIndex((w) => /\d/.test(w));
  return words.slice(0, k < 0 ? words.length : k).join(" ");
};

export type BizfileResult = {
  company: Omit<CosecCompany, "fye" | "data" | "slug"> & { fye?: string; slug: string };
  people: CosecPerson[];
  shareholders: CosecShareholder[];
  shares?: { issued: number; amount?: number; currency?: string; class?: string; classes?: ShareClass[]; treasury?: number };
  lastAgm?: string;
  lastAr?: string;
  /** The FYE the last annual return was for ("2026-06-30"). */
  fyeOfLastAr?: string;
  asAt?: string;
  activity?: string;
};

export function parseBizfile(linesIn: string[]): BizfileResult {
  const lines = linesIn.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const field = (label: string) => {
    const re = new RegExp(`^${label.replace(/[()]/g, "\\$&")}\\s*:\\s*(.*)$`, "i");
    for (let k = 0; k < lines.length; k++) {
      const m = re.exec(lines[k]);
      if (m) return { value: m[1].trim(), at: k };
    }
    return undefined;
  };
  const name = field("Name of Company")?.value ?? "";
  const office = field("Registered Office Address");
  /* the address can run onto the next line, up to "Date of Address" */
  let address = office?.value ?? "";
  if (office && lines[office.at + 1] && !/:/.test(lines[office.at + 1])) address += ` ${lines[office.at + 1]}`;
  const fyeLast = acraDate(field("FYE As At Date of Last AR")?.value);
  const act = field("Primary Activity");
  let activity = act?.value;
  if (act && lines[act.at + 1] && !/:/.test(lines[act.at + 1]) && !/^Page \d/.test(lines[act.at + 1])) activity += ` ${lines[act.at + 1]}`;
  const asAt = acraDate(lines.find((l) => /^\(.*\)\s*Date:/.test(l) || /^Date:/.test(l))?.split("Date:")[1]);

  /* Share capital: every row under "Issued Share Capital", up to "Paid-Up Capital" (0395: Tapmad has ordinary and
     preference rows, and a currency that runs onto a second line: "UNITED STATES OF" / "AMERICA DOLLAR"). */
  let shares: BizfileResult["shares"];
  const sc = lines.findIndex((l) => /^Issued Share Capital/i.test(l));
  if (sc >= 0) {
    const end = lines.findIndex((l, k) => k > sc && /^Paid-Up Capital/i.test(l));
    const block = lines.slice(sc + 1, end < 0 ? sc + 12 : end);
    const classes: ShareClass[] = [];
    block.forEach((l, k) => {
      const m = /^([\d,.]+)\s+([\d,]+)\s+([A-Z ]+?)\s+(ORDINARY|PREFERENCE|OTHERS?)$/.exec(l);
      if (!m) return;
      const more = block[k + 1] && /^[A-Z ]+$/.test(block[k + 1]) && !/^(ORDINARY|PREFERENCE|OTHERS?)$/.test(block[k + 1]) ? ` ${block[k + 1]}` : "";
      classes.push({ class: m[4].charAt(0) + m[4].slice(1).toLowerCase(), issued: Number(m[2].replace(/,/g, "")), amount: Number(m[1].replace(/,/g, "")), currency: currencyCode(`${m[3]}${more}`) });
    });
    if (classes.length === 1) shares = { amount: classes[0].amount, issued: classes[0].issued, currency: classes[0].currency, class: classes[0].class };
    else if (classes.length > 1) {
      const one = classes.every((x) => x.currency === classes[0].currency);
      shares = { issued: classes.reduce((t, x) => t + x.issued, 0), ...(one ? { amount: classes.reduce((t, x) => t + (x.amount ?? 0), 0), currency: classes[0].currency } : {}), classes };
    }
    /* "Company has the following Ordinary Shares held as Treasury Shares" / "Number of Shares Currency" / "120,000 …" */
    const tr = lines.findIndex((l) => /held as Treasury Shares/i.test(l));
    const row = tr >= 0 ? lines.slice(tr + 1, tr + 4).find((l) => /^[\d,]+\s+[A-Z]/.test(l)) : undefined;
    const treasury = row ? Number(row.split(/\s+/)[0].replace(/,/g, "")) : 0;
    if (shares && treasury > 0) shares.treasury = treasury;
  }

  /* Officers: "NAME ID NATIONALITY POSITION 13 NOV 2025" */
  const people: CosecPerson[] = [];
  const oStart = lines.findIndex((l) => /^Officer\(s\)/i.test(l));
  const oEnd = lines.findIndex((l, k) => k > oStart && /^Shareholder\(s\)/i.test(l));
  if (oStart >= 0) {
    const re = new RegExp(`^(.*?)\\s+(${POSITIONS.join("|")})\\s+(\\d{1,2} [A-Z]{3} \\d{4})$`);
    for (const l of lines.slice(oStart + 1, oEnd < 0 ? undefined : oEnd)) {
      const m = re.exec(l);
      if (!m) continue;
      const n = nameBeforeId(m[1]);
      if (n) people.push({ name: tidyName(n), role: pos(m[2]), appointed: acraDate(m[3]) });
    }
  }

  /* Shareholders: "NAME ID NATIONALITY 2,666,667" then "(ORDINARY)". 0395: the row can end with the date the
     address changed ("560,000 17 FEB 2022"), and the class can come after the rest of a long name or country
     ("U.A. (PREFERENCE)", "EMIRATES (PREFERENCE)"). */
  const shareholders: CosecShareholder[] = [];
  const sStart = oEnd >= 0 ? oEnd : lines.findIndex((l) => /^Shareholder\(s\)/i.test(l));
  if (sStart >= 0) {
    for (let k = sStart + 1; k < lines.length; k++) {
      if (/^Abbreviation|^Notes$/i.test(lines[k])) break;
      const row = lines[k].replace(/\s+\d{1,2} [A-Z]{3} \d{4}$/, "");
      const m = /^(.*?)\s+([\d,]{1,15})$/.exec(row);
      const cls = /^(.*?)\s*\((ORDINARY|PREFERENCE|OTHERS?)\)$/.exec(lines[k + 1] ?? "");
      if (!m || !cls) continue;
      let n = nameBeforeId(m[1]);
      /* what is left of the name runs onto the next line; the end of a country name does not */
      const rest = cls[1].trim();
      if (rest && !COUNTRY_ENDS.test(rest)) n = `${n} ${rest}`;
      if (n) shareholders.push({ name: tidyName(n, /\b(PTE|LTD|LIMITED|LLC|INC|U\.A\.|B\.V\.|PSC|N\.V\.)/.test(n)), shares: Number(m[2].replace(/,/g, "")), class: cls[2].charAt(0) + cls[2].slice(1).toLowerCase() });
    }
  }

  const companyName = tidyName(name, true);
  return {
    company: {
      slug: slugFor(companyName),
      name: companyName,
      uen: field("UEN")?.value || undefined,
      incorporated: acraDate(field("Incorporation Date")?.value),
      companyType: (() => {
        const t = field("Company Type")?.value;
        return t ? t.charAt(0) + t.slice(1).toLowerCase() : undefined;
      })(),
      registeredOffice: address ? tidyName(address).replace(/\bSingapore\b/, "Singapore") : undefined,
      status: /LIVE/.test(field("Status of Company")?.value ?? "") ? "Live" : field("Status of Company")?.value,
      fye: fyeLast ? fyeLast.slice(5) : undefined,
    },
    people,
    shareholders,
    shares,
    lastAgm: acraDate(field("Date of Last AGM")?.value),
    lastAr: acraDate(field("Date of Last AR")?.value),
    fyeOfLastAr: fyeLast,
    asAt,
    activity: activity ? activity.charAt(0) + activity.slice(1).toLowerCase() : undefined,
  };
}

/** The new client's file from what the Bizfile says (the team checks it before saving). */
export function companyFromBizfile(b: BizfileResult, fye: string): CosecCompany {
  const filings = b.fyeOfLastAr
    ? [
        ...(b.lastAgm ? [{ fye: b.fyeOfLastAr, kind: "agm" as const, done: b.lastAgm, note: "From the Bizfile" }] : []),
        ...(b.lastAr ? [{ fye: b.fyeOfLastAr, kind: "ar" as const, done: b.lastAr, note: "From the Bizfile" }] : []),
      ]
    : [];
  return {
    ...b.company,
    fye,
    data: {
      shares: b.shares,
      people: b.people,
      shareholders: b.shareholders,
      filings,
      documents: b.asAt ? [{ title: `Bizfile (as at ${b.asAt.split("-").reverse().join("/")})`, date: b.asAt, folder: "Bizfile" }] : [],
      invoices: [],
      history: [{ date: b.asAt ?? new Date().toISOString().slice(0, 10), text: "Client added from the ACRA Business Profile" }],
    },
  };
}
