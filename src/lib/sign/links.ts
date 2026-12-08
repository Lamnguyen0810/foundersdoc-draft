import type { SignField } from "./store";
import {
  formSpots,
  type FormDetails,
  type PdfText,
  type SignForm,
} from "./forms";

/**
 * 0348 (Rachel / Lam, 8 Dec 2026): FD Sign links set up from the dashboard, our own PowerForms.
 * A link = a document + where the boxes go + (optionally) Founders Doc's signature, signed once.
 * Anyone with the link types their details and signs their own copy. Stored in sign_links (SQL 153);
 * the Letter of Engagement from 0347 (lib/sign/forms.ts) still works until it is moved here.
 * Pure, so it can be tested.
 */

/** who a box is for: 1 = the person using the link, 2 = Founders Doc (signed once, when the link is made) */
export const CLIENT = 1;
export const FD = 2;

export type Fill = "company" | "email" | "name";

export interface LinkField extends SignField {
  /** a text box filled in from the form: their company, email or name (they can still change it) */
  fill?: Fill | null;
}

export interface SignLink {
  slug: string;
  title: string;
  heading: string;
  intro: string | null;
  role: string;
  askCompany: boolean;
  fields: LinkField[];
  /** null = Founders Doc does not sign */
  fd: { name: string; title: string | null } | null;
  cc: string[];
  slackChannel: string | null;
  active: boolean;
  fileName: string;
  pageCount: number | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SLACK = /^[CGD][A-Z0-9]{6,}$/;
const KINDS = new Set([
  "signature",
  "date",
  "name",
  "initials",
  "text",
  "checkbox",
]);
const line = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** "Letter of Engagement (2026)" → "letter-of-engagement-2026" */
export function slugFrom(s: string): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}
export const okSlug = (s: string) =>
  /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(s);

/** The boxes as sent from the dashboard, checked: inside the page, known kinds, the client has a signature. */
export function cleanFields(raw: unknown, pages: number): LinkField[] {
  const out: LinkField[] = [];
  for (const r of Array.isArray(raw) ? raw.slice(0, 60) : []) {
    const f = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    const kind = String(f.kind ?? "");
    const position = Number(f.position);
    const page = Number(f.page);
    const [x, y, w, h] = [f.x, f.y, f.w, f.h].map(Number);
    if (
      !KINDS.has(kind) ||
      (position !== CLIENT && position !== FD) ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > pages
    )
      continue;
    if (
      ![x, y, w, h].every(Number.isFinite) ||
      w <= 0 ||
      h <= 0 ||
      x < 0 ||
      y < 0 ||
      x + w > 1.001 ||
      y + h > 1.001
    )
      continue;
    /* Founders Doc only signs (its signature is drawn on the document once) */
    if (position === FD && kind !== "signature") continue;
    const field: LinkField = {
      position,
      kind: kind as LinkField["kind"],
      page,
      x,
      y,
      w,
      h,
    };
    if (kind === "text" || kind === "checkbox") {
      field.label = line(f.label, 60) || (kind === "text" ? "Text" : "I agree");
      field.required =
        f.required === undefined ? kind === "text" : f.required === true;
      const fill =
        f.fill === "company" || f.fill === "email" || f.fill === "name"
          ? f.fill
          : null;
      if (kind === "text" && fill) field.fill = fill;
    }
    out.push(field);
  }
  return out;
}

/** A link's settings from the dashboard, checked; or what is wrong. */
export function readLink(
  raw: unknown,
  pages: number,
):
  | { link: Omit<SignLink, "active" | "fileName" | "pageCount"> }
  | { error: string } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const title = line(r.title, 200);
  if (title.length < 2)
    return { error: "Give the link a name, e.g. Letter of Engagement." };
  const slug = slugFrom(String(r.slug ?? "") || title);
  if (!okSlug(slug))
    return {
      error: "The web address needs 3 to 60 letters, numbers or dashes.",
    };
  const fields = cleanFields(r.fields, pages);
  if (!fields.some((f) => f.position === CLIENT && f.kind === "signature"))
    return { error: "Add a signature box for the person signing." };
  const fdOn = r.fd !== null && typeof r.fd === "object";
  const fdName = fdOn ? line((r.fd as Record<string, unknown>).name, 120) : "";
  if (fdOn && !fdName)
    return {
      error:
        "Who signs for Founders Doc? Add their name, or untick Founders Doc signs.",
    };
  if (fdOn && !fields.some((f) => f.position === FD))
    return {
      error:
        "Place Founders Doc's signature on the document, or untick Founders Doc signs.",
    };
  const cc = [
    ...new Set(
      (Array.isArray(r.cc) ? r.cc : String(r.cc ?? "").split(/[,\s;]+/))
        .map((e) =>
          String(e ?? "")
            .trim()
            .toLowerCase(),
        )
        .filter(Boolean),
    ),
  ];
  if (cc.length > 5 || cc.some((e) => !EMAIL.test(e) || e.length > 200))
    return { error: "Copies: up to 5 valid email addresses." };
  const slack = line(r.slackChannel, 30).toUpperCase();
  if (slack && !SLACK.test(slack))
    return {
      error:
        "Slack updates: paste the channel ID (it starts with C, e.g. C0123ABCD45).",
    };
  const askCompany = r.askCompany !== false;
  return {
    link: {
      slug,
      title,
      heading: line(r.heading, 120) || title,
      intro: line(r.intro, 600) || null,
      role: line(r.role, 80) || "Client",
      askCompany,
      /* no company question = no company box to fill from it */
      fields: fields
        .filter((f) => fdOn || f.position === CLIENT)
        .map((f) =>
          !askCompany && f.fill === "company" ? { ...f, fill: null } : f,
        ),
      fd: fdOn
        ? {
            name: fdName,
            title: line((r.fd as Record<string, unknown>).title, 80) || null,
          }
        : null,
      cc,
      slackChannel: slack || null,
    },
  };
}

/** The details the form asks for, checked (company only when the link asks for it). */
export function readLinkDetails(
  raw: unknown,
  askCompany: boolean,
): { details: FormDetails } | { error: string } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const d = {
    company: line(r.company, 120),
    name: line(r.name, 120),
    email: line(r.email, 200).toLowerCase(),
  };
  if (askCompany && d.company.length < 2)
    return {
      error:
        "Please enter your company's name (or your own name if you are signing for yourself).",
    };
  if (d.name.length < 2) return { error: "Please enter your full name." };
  if (!EMAIL.test(d.email))
    return { error: "Please enter a valid email address." };
  return { details: askCompany ? d : { ...d, company: "" } };
}

/** The signer's boxes for one request: Founders Doc's are left out (already drawn), company / email / name filled in. */
export function clientFields(
  link: Pick<SignLink, "fields">,
  d: FormDetails,
): SignField[] {
  return link.fields
    .filter((f) => f.position === CLIENT)
    .map(({ fill, ...f }) =>
      f.kind === "text" && fill
        ? {
            ...f,
            value:
              fill === "company"
                ? d.company
                : fill === "email"
                  ? d.email
                  : d.name,
          }
        : f,
    );
}

/** Where Founders Doc's signature is drawn once. */
export const fdSpots = (link: Pick<SignLink, "fields">) =>
  link.fields.filter((f) => f.position === FD);

/** Each request's title: "Letter of Engagement – Acme Pte. Ltd." (or their name with no company). */
export const requestTitle = (link: Pick<SignLink, "title">, d: FormDetails) =>
  `${link.title} – ${d.company || d.name}`.slice(0, 200);

/** The 0347 Letter of Engagement as a link: its boxes found from the letter's own text. */
export function codeLink(
  form: SignForm,
  texts: PdfText[],
  pages: number,
): SignLink | null {
  const s = formSpots(texts);
  if (!s) return null;
  const fields: LinkField[] = [
    { position: CLIENT, kind: "signature", ...s.signature },
    ...(s.date ? [{ position: CLIENT, kind: "date" as const, ...s.date }] : []),
    {
      position: CLIENT,
      kind: "text",
      ...s.company,
      label: "For and on behalf of",
      required: true,
      fill: "company",
    },
    {
      position: CLIENT,
      kind: "text",
      ...s.name,
      label: "Name",
      required: true,
      fill: "name",
    },
    {
      position: CLIENT,
      kind: "text",
      ...s.email,
      label: "Email",
      required: true,
      fill: "email",
    },
    ...(s.fd ? [{ position: FD, kind: "signature" as const, ...s.fd }] : []),
  ];
  return {
    slug: form.slug,
    title: form.title,
    heading: form.heading,
    intro: form.intro,
    role: form.role,
    askCompany: true,
    fields,
    fd: s.fd
      ? { name: form.fdSignatory.name, title: form.fdSignatory.title }
      : null,
    cc: [],
    slackChannel: null,
    active: true,
    fileName: form.pdf.split("/").pop() ?? "document.pdf",
    pageCount: pages,
  };
}
