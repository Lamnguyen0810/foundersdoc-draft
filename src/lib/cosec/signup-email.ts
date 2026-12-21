import { SIGNUP_CC, SIGNUP_TO, mailtoHref } from "@/lib/esop/signup-email";

/**
 * 0421 (FD Cosec landing page, /fd-cosec): "Contact Founders Doc to get started", the same way as FD ESOP. The
 * visitor answers a few questions and this writes the email for them to send: to administrator@, with
 * fd.documents@ in cc. Nothing is sent or stored by the site. Singapore companies only (FD Cosec is Singapore).
 */
export { SIGNUP_CC, SIGNUP_TO, mailtoHref };

export const STAGES = ["Already incorporated in Singapore", "Not yet: we want to incorporate a Singapore company"] as const;

export const NEEDS = [
  "Company secretary and annual compliance (AGM, annual return)",
  "Incorporate a new company",
  "Move from our current company secretary",
  "Change of directors or officers",
  "Allotment or transfer of shares",
  "Set up an ESOP vehicle",
] as const;

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

export type CosecAnswers = {
  name: string;
  role?: string;
  email: string;
  phone?: string;
  stage?: string;
  company: string;
  uen?: string;
  /** financial year end month, e.g. "June" */
  fyeMonth?: string;
  needs: string[];
  notes?: string;
};

const clean = (v: string | undefined, max = 200) => (v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, max);
/** A Singapore UEN: 9 digits + letter (company, e.g. 202512345K), 8 digits + letter (business), or T08LL1234A. */
export const isUen = (v: string | undefined) => /^(\d{9}[A-Z]|\d{8}[A-Z]|[TSR]\d{2}[A-Z]{2}\d{4}[A-Z])$/.test((v ?? "").trim().toUpperCase());
export const isIncorporated = (stage: string | undefined) => stage === STAGES[0];

/** Missing or wrong answers, as short messages (empty: ready). */
export function checkCosec(a: CosecAnswers): string[] {
  const out: string[] = [];
  if (clean(a.name).length < 2) out.push("Add your name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean(a.email))) out.push("Add a valid email address.");
  if (!clean(a.stage)) out.push("Choose whether your company is incorporated yet.");
  else if (isIncorporated(a.stage)) {
    if (clean(a.company).length < 2) out.push("Add your company's name.");
    if (!isUen(a.uen)) out.push("Add your company's UEN (e.g. 202512345K).");
  } else if (clean(a.company).length < 2) out.push("Add the name you would like for your company.");
  return out;
}

export function cosecEmail(a: CosecAnswers): { to: string; cc: string; subject: string; body: string } {
  const inc = isIncorporated(a.stage);
  const company = clean(a.company, 120);
  const line = (label: string, v: string | undefined, max = 200) => (clean(v, max) ? `${label}: ${clean(v, max)}` : null);
  const needs = a.needs.filter((n) => (NEEDS as readonly string[]).includes(n));
  const month = (MONTHS as readonly string[]).includes(a.fyeMonth ?? "") ? a.fyeMonth : undefined;
  const body = [
    "Hello Founders Doc,",
    "",
    inc ? "We would like Founders Doc to look after our company secretarial work. Our details are below." : "We would like to incorporate a Singapore company with Founders Doc. Our details are below.",
    "",
    line(inc ? "Company" : "Proposed company name", company, 120),
    inc ? line("UEN", clean(a.uen, 12).toUpperCase(), 12) : null,
    inc && month ? `Financial year end: end of ${month}` : null,
    line("Contact", [clean(a.name, 80), clean(a.role, 80)].filter(Boolean).join(", "), 170),
    line("Email", a.email, 120),
    line("Phone", a.phone, 40),
    needs.length ? `We would like help with: ${needs.map((n) => n.charAt(0).toLowerCase() + n.slice(1)).join("; ")}.` : null,
    clean(a.notes, 1000) ? `\nAnything else:\n${clean(a.notes, 1000)}` : null,
    "",
    "Thank you,",
    clean(a.name, 80),
  ]
    .filter((x): x is string => x !== null)
    .join("\n");
  const subject = inc ? `FD Cosec: request from ${company}` : `FD Cosec: incorporation request for ${company}`;
  return { to: SIGNUP_TO, cc: SIGNUP_CC, subject, body };
}
