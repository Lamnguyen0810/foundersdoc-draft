/**
 * 0329 (Rachel, 2 Dec 2026): a holder who already has an Option Certificate on the ESOP dashboard
 * (e.g. Batch 8 Tranche 1) has their nationality on it, which the Letter of Grant does not. Read it
 * from their last certificate so the next one is filled in the same way.
 *
 * A certificate's top line prints the values over their blanks, side by side:
 *     Mikaela Anne Warren        Australian        Identification No.: …
 *     THIS IS TO CERTIFY that ______ of ______ of ______ is the Option Holder …
 * (on some, "Identification No.: …" sits on the CERTIFY line itself, or one line lower).
 * The cells come from pdfCells (pieces far apart kept apart). Nothing is guessed: the name must be
 * this holder's (never the Director's), else nothing is filled in. Pure, so it can be tested.
 */

export interface PriorCertificate {
  number: number | null; // the "Option Certificate No." printed on it
  legalName: string | null; // as printed, e.g. "Mikaela Anne Warren"
  nationality: string | null; // as printed, e.g. "Australian", "Malaysian citizenship"
  idNo: string | null;
  found: string[];
  warnings: string[];
}

export interface PriorCheck {
  expectNames?: string[]; // the holder's names on the dashboard (short + legal)
  avoidNames?: string[]; // never the holder: the Director, the company contact
}

const tokens = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((t) => t.length > 1);
const overlap = (a: string, b: string) => {
  const tb = new Set(tokens(b));
  return tokens(a).filter((t) => tb.has(t)).length;
};

const ID = /Identification\s+(?:No\.?|Number)\s*:?\s*([A-Z0-9][A-Z0-9-]{4,30})/i;
/* pieces of the form itself, never a value */
const FORM = /THIS IS TO CERTIFY|is the Option Holder|OPTION CERTIFICATE|Option Certificate No|to a maximum of|ESOP Shares|was granted|the "Company"|Registration Number|Incorporated in|PAYMENT SOLUTIONS|envelope id/i;
const isValue = (c: string) => {
  const t = c.replace(/_+/g, " ").replace(/^\s*of\s+|\s+of\s*$/gi, "").trim();
  return t.length > 1 && !/^of$/i.test(t) && !FORM.test(c) && /\p{L}{2,}/u.test(t) && !/\d/.test(t) && t.length <= 80 ? t : "";
};

export function parseCertificateCells(rows: string[][], check: PriorCheck = {}): PriorCertificate {
  const f: PriorCertificate = { number: null, legalName: null, nationality: null, idNo: null, found: [], warnings: [] };
  const at = rows.findIndex((r) => r.some((c) => /THIS IS TO CERTIFY/i.test(c)));
  if (at < 0) {
    f.warnings.push("This doesn't look like an Option Certificate.");
    return f;
  }
  for (const r of rows.slice(0, at)) {
    for (const c of r) {
      const m = /^\s*(?:Option Certificate No\.?\s*:?\s*)?(\d{1,4})\s*_*\s*$/i.exec(c);
      if (m && f.number == null) f.number = Number(m[1]);
    }
  }

  /* the values: the two lines above the CERTIFY line, that line, and the one below it */
  const near = rows.slice(Math.max(0, at - 2), at + 2);
  let id: string | null = null;
  const values: string[] = [];
  for (const r of near) {
    for (const c of r) {
      const m = ID.exec(c);
      if (m && !id) id = m[1].toUpperCase();
      const rest = isValue(c.replace(ID, ""));
      if (rest) values.push(rest);
    }
  }
  const expect = (check.expectNames ?? []).filter(Boolean);
  const avoid = (check.avoidNames ?? []).filter(Boolean);
  const isAvoided = (v: string) => avoid.some((a) => overlap(v, a) >= Math.min(2, tokens(a).length));
  const nameAt = values.findIndex((v) => !isAvoided(v) && (expect.length ? expect.some((e) => overlap(v, e) >= Math.min(2, tokens(e).length)) : tokens(v).length >= 2));
  if (nameAt < 0) {
    /* someone else's certificate, or the name is not text: fill in nothing */
    f.warnings.push("The last Option Certificate on file doesn't show this holder's name as text: check it by hand.");
    return f;
  }
  f.legalName = values[nameAt];
  /* the nationality is the value printed after the name (a word or two, no digits) */
  const nat = values
    .slice(nameAt + 1)
    .map((v) => v.replace(/^\s*Nationality\s*:\s*/i, "").trim())
    .find((v) => !isAvoided(v) && overlap(v, f.legalName!) === 0 && tokens(v).length <= 3 && !/^[[(]/.test(v));
  if (nat) f.nationality = nat;
  if (id) f.idNo = id;

  const keys: Array<[keyof PriorCertificate, string]> = [
    ["nationality", "nationality"],
    ["legalName", "name"],
    ["idNo", "ID number"],
  ];
  f.found = keys.filter(([k]) => f[k] != null).map(([, label]) => label);
  if (!f.nationality) f.warnings.push("No nationality on the last certificate: type it.");
  return f;
}

/** Does the earlier certificate's name only add to the one we have (a middle name)? Then it is safe to use. */
export function addsToName(current: string, earlier: string): boolean {
  const cur = tokens(current);
  const old = new Set(tokens(earlier));
  return cur.length > 0 && cur.every((t) => old.has(t)) && old.size > cur.length;
}

/** The same check the other way round, for a note: do the two names differ at all? */
export function sameName(a: string, b: string): boolean {
  const ta = tokens(a).sort().join(" ");
  const tb = tokens(b).sort().join(" ");
  return ta === tb;
}
