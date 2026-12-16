import type { SignField } from "./store";

/**
 * 0347 (Rachel, 8 Dec 2026): FD Sign links, our own version of DocuSign's PowerForm.
 * One public link per document (foundersdoc.com/sign/form/<slug>): the client types their
 * details, confirms their email with a code, then signs on the usual signing page.
 * Founders Doc's signature is already on the letter ("i would also prefer not to have to sign
 * all the time"), so nobody at Founders Doc has to sign each one.
 *
 * Pure, so it can be tested: where the boxes go is read from the PDF's own text (the blank
 * lines next to "Date:", "For and on behalf of", "Name:", "Email:"), so a new version of the
 * letter only needs the PDF replaced, as long as those labels stay.
 */

export interface SignForm {
  slug: string;
  /** the title of each signing request, before " – <company>" */
  title: string;
  /** under public/ */
  pdf: string;
  /** the client's role on the signing page and in the audit trail */
  role: string;
  /** who signs for Founders Doc (already on the letter) */
  fdSignatory: { name: string; title: string };
  heading: string;
  intro: string;
}

export const SIGN_FORMS: Record<string, SignForm> = {
  engagement: {
    slug: "engagement",
    title: "Letter of Engagement with Founders Doc",
    /* 0397: kept out of public/ (it used to open at foundersdoc.com/sign/forms/…): read from private/sign-forms */
    pdf: "letter-of-engagement.pdf",
    role: "Client",
    fdSignatory: { name: "Rachel Wong", title: "Director" },
    heading: "Letter of Engagement",
    intro:
      "Thank you for choosing to engage Founders Doc. Before we begin, please review and sign our Letter of Engagement. It only takes about 2 minutes, and you can read every page before you sign.",
  },
};

/**
 * 0397 (Rachel, 17 Dec 2026: "is the LOE on our website… pls take it down"): the built-in letter's PDF is not a
 * public file any more. It is read from private/sign-forms on the server (bundled with the routes that need it,
 * next.config outputFileTracingIncludes), so the only way to see it is through its signing link.
 */
export const PRIVATE_FORMS_DIR = "private/sign-forms";

export const signForm = (slug: string): SignForm | null =>
  Object.hasOwn(SIGN_FORMS, slug) ? SIGN_FORMS[slug] : null;

export interface FormDetails {
  company: string;
  name: string;
  email: string;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** The client's details from the form, or what is wrong with them. */
export function readDetails(
  raw: unknown,
): { details: FormDetails } | { error: string } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const details = {
    company: clean(r.company, 120),
    name: clean(r.name, 120),
    email: clean(r.email, 200).toLowerCase(),
  };
  if (details.company.length < 2)
    return {
      error:
        "Please enter your company's name (or your own name if you are signing for yourself).",
    };
  if (details.name.length < 2) return { error: "Please enter your full name." };
  if (!EMAIL.test(details.email))
    return { error: "Please enter a valid email address." };
  return { details };
}

/** A box on a page, as fractions of the page from the top left (like SignField). */
export interface Spot {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfText {
  page: number;
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FormSpots {
  date: Spot | null;
  signature: Spot;
  company: Spot;
  name: Spot;
  email: Spot;
  /** where Founders Doc's signature goes (above "FOR AND ON BEHALF OF FOUNDERS DOC") */
  fd: Spot | null;
}

const isLine = (t: PdfText) => /^_{5,}$/.test(t.str.replace(/\s+/g, ""));
const near = (a: PdfText, b: PdfText) =>
  Math.abs(a.y + a.h / 2 - (b.y + b.h / 2)) < 0.012;
/** the blank line to the right of a label, on the same row (a line printed in pieces is joined into one) */
function lineAfter(texts: PdfText[], label: PdfText): PdfText | null {
  const parts = texts
    .filter(
      (t) =>
        t.page === label.page && isLine(t) && t.x > label.x && near(t, label),
    )
    .sort((a, b) => a.x - b.x);
  if (!parts.length) return null;
  const line = { ...parts[0] };
  for (const p of parts.slice(1)) {
    if (p.x - (line.x + line.w) > 0.02) break;
    line.w = p.x + p.w - line.x;
  }
  return line;
}
/** a box sitting on a blank line */
const onLine = (l: PdfText, h: number, minW = 0.2): Spot => ({
  page: l.page,
  x: l.x,
  y: l.y + l.h * 0.85 - h,
  w: Math.max(l.w, minW),
  h,
});

/** Where the client's boxes (and Founders Doc's signature) go, read from the PDF's text. Null when the labels can't be found. */
export function formSpots(texts: PdfText[]): FormSpots | null {
  /* the heading "CLIENT ACKNOWLEDGEMENT PORTION" (capitals; the words may be separate pieces of text) */
  const ack = texts.find((t) => /ACKNOWLEDGEMENT/.test(t.str));
  if (!ack) return null;
  const on = texts.filter((t) => t.page === ack.page && t.y > ack.y);
  const forLabel = on.find(
    (t) => /^For and on behalf of/i.test(t.str) && !/FOUNDERS DOC/i.test(t.str),
  );
  const nameLabel = on.find((t) => /^Name:?$/i.test(t.str));
  const emailLabel = on.find((t) => /^Email:?$/i.test(t.str));
  if (!forLabel || !nameLabel || !emailLabel) return null;
  const company = lineAfter(texts, forLabel);
  const name = lineAfter(texts, nameLabel);
  const email = lineAfter(texts, emailLabel);
  /* the signature line: the last blank line above "For and on behalf of" */
  const sign = on
    .filter((t) => isLine(t) && t.y < forLabel.y - 0.005)
    .sort((a, b) => b.y - a.y)[0];
  if (!company || !name || !email || !sign) return null;

  const dateLabel = texts.find(
    (t) => t.page < ack.page && /^Date:?$/i.test(t.str),
  );
  const dateLine = dateLabel ? lineAfter(texts, dateLabel) : null;

  /* "FOR AND ON BEHALF OF FOUNDERS DOC PTE. LTD." (capitals; justified text may split it into words) */
  const fdLabel = texts.find(
    (t) =>
      t.page <= ack.page &&
      /^FOR( AND ON BEHALF OF)?$/.test(t.str) &&
      texts.some(
        (b) => b.page === t.page && near(b, t) && /BEHALF/.test(b.str),
      ),
  );
  /* the space between the text above ("Many thanks,") and the signature line over that label */
  let fd: Spot | null = null;
  if (fdLabel) {
    const above = texts
      .filter((t) => t.page === fdLabel.page && t.y + t.h < fdLabel.y - 0.004)
      .sort((a, b) => b.y + b.h - (a.y + a.h))[0];
    const top = above ? above.y + above.h + 0.004 : fdLabel.y - 0.05;
    const h = Math.min(0.05, Math.max(0.024, fdLabel.y - 0.008 - top));
    fd = {
      page: fdLabel.page,
      x: fdLabel.x,
      y: fdLabel.y - 0.008 - h,
      w: 0.26,
      h,
    };
  }

  return {
    date: dateLine ? onLine(dateLine, 0.022, 0.18) : null,
    signature: onLine(sign, 0.055, 0.26),
    company: onLine(company, 0.022),
    name: onLine(name, 0.022),
    email: onLine(email, 0.022),
    fd,
  };
}

/** The client's boxes (signer 1): their signature, today's date, and their details already filled in (they can still change them). */
export function formFields(s: FormSpots, d: FormDetails): SignField[] {
  const text = (spot: Spot, label: string, value: string): SignField => ({
    position: 1,
    kind: "text",
    ...spot,
    label,
    required: true,
    value,
  });
  return [
    { position: 1, kind: "signature", ...s.signature },
    ...(s.date ? [{ position: 1, kind: "date" as const, ...s.date }] : []),
    text(s.company, "For and on behalf of", d.company),
    text(s.name, "Name", d.name),
    text(s.email, "Email", d.email),
  ];
}

/** The request's title: "Letter of Engagement with Founders Doc – Acme Pte. Ltd." */
export const formTitle = (f: SignForm, d: FormDetails) =>
  `${f.title} – ${d.company}`.slice(0, 200);
