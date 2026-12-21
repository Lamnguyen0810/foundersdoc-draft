/**
 * 0418 (Rachel, 21 Dec 2026): FD ESOP sign-up starts with "Contact Founders Doc". The visitor answers a few
 * questions and this writes the email for them to send: to administrator@, with fd.documents@ in cc.
 * Nothing is sent or stored by the site; the visitor sends it from their own email.
 */

export const SIGNUP_TO = "administrator@foundersdoc.com";
export const SIGNUP_CC = "fd.documents@foundersdoc.com";

export const PLAN_STAGES = [
  "We have an ESOP and have granted options",
  "Our ESOP is approved, but no options are granted yet",
  "We do not have an ESOP yet",
] as const;

export const HOLDER_COUNTS = ["1 to 10", "11 to 50", "51 to 200", "More than 200", "Not sure yet"] as const;

export const HELP_WITH = [
  "Set up the dashboard for us",
  "Move our existing register and documents",
  "Draft or review our ESOP documents",
  "Run the vesting and certificates with us",
] as const;

export type SignupAnswers = {
  name: string;
  role?: string;
  email: string;
  phone?: string;
  company: string;
  uen?: string;
  country?: string;
  stage?: string;
  holders?: string;
  help: string[];
  notes?: string;
};

/** 0420 (Rachel, 21 Dec 2026: "we start with SG first"): FD ESOP is for Singapore companies for now. */
export const isSingapore = (country: string | undefined) => !country || /^\s*(singapore|sg)\s*$/i.test(country);
/** A Singapore UEN: 9 digits + letter (company, e.g. 202512345K), 8 digits + letter (business), or T08LL1234A. */
export const isUen = (v: string | undefined) => /^(\d{9}[A-Z]|\d{8}[A-Z]|[TSR]\d{2}[A-Z]{2}\d{4}[A-Z])$/.test((v ?? "").trim().toUpperCase());

const clean = (v: string | undefined, max = 200) => (v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, max);

/** Missing or wrong answers, as short messages (empty: ready). */
export function checkSignup(a: SignupAnswers): string[] {
  const out: string[] = [];
  if (clean(a.name).length < 2) out.push("Add your name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean(a.email))) out.push("Add a valid email address.");
  if (clean(a.company).length < 2) out.push("Add your company's name.");
  if (isSingapore(a.country)) {
    if (!isUen(a.uen)) out.push("Add your company's UEN (e.g. 202512345K).");
  } else if (clean(a.country).length < 2) out.push("Add the country your company is incorporated in.");
  if (!clean(a.stage)) out.push("Choose where your ESOP is at.");
  return out;
}

export function signupEmail(a: SignupAnswers): { to: string; cc: string; subject: string; body: string } {
  const company = clean(a.company, 120);
  const line = (label: string, v: string | undefined, max = 200) => (clean(v, max) ? `${label}: ${clean(v, max)}` : null);
  const help = a.help.filter((h) => (HELP_WITH as readonly string[]).includes(h));
  const body = [
    "Hello Founders Doc,",
    "",
    "We would like to set up an FD ESOP dashboard. Our details are below.",
    "",
    line("Company", company, 120),
    isSingapore(a.country) ? line("UEN", clean(a.uen, 30).toUpperCase(), 30) : null,
    line("Country of incorporation", isSingapore(a.country) ? "Singapore" : a.country, 60),
    line("Contact", [clean(a.name, 80), clean(a.role, 80)].filter(Boolean).join(", "), 170),
    line("Email", a.email, 120),
    line("Phone", a.phone, 40),
    line("Our ESOP", a.stage, 120),
    line("Option holders (about)", a.holders, 40),
    help.length ? `We would like help to: ${help.map((h) => h.charAt(0).toLowerCase() + h.slice(1)).join("; ")}.` : null,
    clean(a.notes, 1000) ? `\nAnything else:\n${clean(a.notes, 1000)}` : null,
    "",
    "Thank you,",
    clean(a.name, 80),
  ]
    .filter((x): x is string => x !== null)
    .join("\n");
  const subject = isSingapore(a.country) ? `FD ESOP dashboard: sign-up request from ${company}` : `FD ESOP dashboard: request from ${company} (${clean(a.country, 60)})`;
  return { to: SIGNUP_TO, cc: SIGNUP_CC, subject, body };
}

export function mailtoHref(e: { to: string; cc: string; subject: string; body: string }): string {
  return `mailto:${e.to}?cc=${encodeURIComponent(e.cc)}&subject=${encodeURIComponent(e.subject)}&body=${encodeURIComponent(e.body)}`;
}
