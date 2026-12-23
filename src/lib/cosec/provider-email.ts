import { SIGNUP_CC, SIGNUP_TO } from "@/lib/esop/signup-email";

/**
 * 0428 (Rachel, huddle 22 Dec 2026): FD Cosec for company secretarial providers (/fd-cosec/providers). A firm that
 * provides company secretarial services answers a few questions and this writes the email for them to send: to
 * administrator@, with fd.documents@ in cc, the same way as the FD Cosec and FD ESOP pages. Nothing is sent or
 * stored by the site.
 */

export const PROVIDER_NEEDS = [
  "Generate our clients' company secretarial papers in our own format",
  "Automatic deadline reminders to our clients (AGM, annual return, ECI, Form C-S)",
  "Payment reminders for our invoices",
  "A dashboard for each of our clients",
] as const;

export const PROVIDER_SIZES = ["Fewer than 50 companies", "50 to 200 companies", "More than 200 companies"] as const;

export type ProviderAnswers = {
  name: string;
  role?: string;
  email: string;
  phone?: string;
  firm: string;
  size?: string;
  needs: string[];
  notes?: string;
};

const clean = (v: string | undefined, max = 200) => (v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, max);

/** Missing or wrong answers, as short messages (empty: ready). */
export function checkProvider(a: ProviderAnswers): string[] {
  const out: string[] = [];
  if (clean(a.name).length < 2) out.push("Add your name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean(a.email))) out.push("Add a valid email address.");
  if (clean(a.firm).length < 2) out.push("Add your firm's name.");
  if (!a.needs.some((n) => (PROVIDER_NEEDS as readonly string[]).includes(n))) out.push("Choose at least one thing you would like to do.");
  return out;
}

export function providerEmail(a: ProviderAnswers): { to: string; cc: string; subject: string; body: string } {
  const firm = clean(a.firm, 120);
  const line = (label: string, v: string | undefined, max = 200) => (clean(v, max) ? `${label}: ${clean(v, max)}` : null);
  const needs = a.needs.filter((n) => (PROVIDER_NEEDS as readonly string[]).includes(n));
  const size = (PROVIDER_SIZES as readonly string[]).includes(a.size ?? "") ? a.size : undefined;
  const body = [
    "Hello Founders Doc,",
    "",
    "We provide company secretarial services and would like to know more about FD Cosec for providers. Our details are below.",
    "",
    line("Firm", firm, 120),
    size ? `Companies we look after: ${size.charAt(0).toLowerCase() + size.slice(1)}` : null,
    line("Contact", [clean(a.name, 80), clean(a.role, 80)].filter(Boolean).join(", "), 170),
    line("Email", a.email, 120),
    line("Phone", a.phone, 40),
    needs.length ? `We would like to: ${needs.map((n) => n.charAt(0).toLowerCase() + n.slice(1)).join("; ")}.` : null,
    clean(a.notes, 1000) ? `\nAnything else:\n${clean(a.notes, 1000)}` : null,
    "",
    "Thank you,",
    clean(a.name, 80),
  ]
    .filter((x): x is string => x !== null)
    .join("\n");
  return { to: SIGNUP_TO, cc: SIGNUP_CC, subject: `FD Cosec for providers: request from ${firm}`, body };
}
