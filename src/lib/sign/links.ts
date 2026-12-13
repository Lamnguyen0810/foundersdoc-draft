import type { SignField } from "./store";
import {
  formSpots,
  type FormDetails,
  type PdfText,
  type SignForm,
} from "./forms";

/**
 * 0348 · 0349: FD Sign links, our own PowerForms, set up from the dashboard.
 * A link = a document + where the boxes go + how the sender signs. Anyone with the link types
 * their details and signs their own copy. Any FD Sign account can make links (0349); the sender
 * chooses whether they sign too:
 *   none     only the person using the link signs
 *   already  the sender's signature is already on the uploaded document
 *   once     the sender signs once now, and it is put on every copy (no signing each one)
 * Stored in sign_links (SQL 153 · 154); the 0347 Letter of Engagement (lib/sign/forms.ts) still
 * works until it is moved there. Pure, so it can be tested.
 */

/** who a box is for: 1 = the person using the link, 2 = the sender (signed once, when the link is made) */
export const CLIENT = 1;
export const SENDER = 2;
/** 0348's name for the sender's boxes */
export const FD = SENDER;

export type Fill = "company" | "email" | "name";
/** 0353: "invite" = someone (e.g. the Director) signs once first, on their own FD Sign request; the link waits until they have */
export type FirstMode = "none" | "already" | "once" | "invite";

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
  /** 0382: the visitor gives their name and email before the document can be viewed, so Slack can say who opened the link */
  askFirst: boolean;
  fields: LinkField[];
  /** how the sender signs; name / title: who signs (for "once" and "already") */
  first: {
    mode: FirstMode;
    name: string | null;
    title: string | null;
    drawn?: boolean;
    /** 0353 "invite": who signs first, and their FD Sign request */
    email?: string | null;
    envelopeId?: string | null;
  };
  /** whose link it is (null = a Founders Doc link from before 0349, or the built-in one) */
  owner: { id: string; email: string; name: string } | null;
  /** the requests show as from Founders Doc (Founders Doc admins only) */
  fromFd: boolean;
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

/** The boxes as sent from the dashboard, checked: inside the page, known kinds. */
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
      (position !== CLIENT && position !== SENDER) ||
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
    /* the sender only signs (their signature is drawn on the document once) */
    if (position === SENDER && kind !== "signature") continue;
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

/** how the sender signs, from the dashboard (0348's { fd: { name, title } } still reads as "once") */
function readFirst(r: Record<string, unknown>): {
  mode: FirstMode;
  name: string;
  title: string;
  email: string;
} {
  const f = (
    r.first && typeof r.first === "object"
      ? r.first
      : r.fd && typeof r.fd === "object"
        ? { mode: "once", ...(r.fd as object) }
        : { mode: "none" }
  ) as Record<string, unknown>;
  const mode: FirstMode =
    f.mode === "once" || f.mode === "already" || f.mode === "invite" ? f.mode : "none";
  return { mode, name: line(f.name, 120), title: line(f.title, 80), email: line(f.email, 200).toLowerCase() };
}

/** A link's settings from the dashboard, checked; or what is wrong. */
export function readLink(
  raw: unknown,
  pages: number,
):
  | {
      link: Omit<
        SignLink,
        "active" | "fileName" | "pageCount" | "owner" | "fromFd"
      >;
    }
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
  const first = readFirst(r);
  if (first.mode === "once" && !first.name)
    return {
      error: "Who signs once now? Add their name, or choose another option.",
    };
  if (first.mode === "invite" && !first.name) return { error: "Who signs first? Add their name." };
  if (first.mode === "invite" && !EMAIL.test(first.email)) return { error: "Who signs first? Add a valid email address: they get the link to sign there." };
  if (first.mode === "invite" && !fields.some((f) => f.position === SENDER))
    return { error: `Place ${first.name}'s signature on the document (Fields), or choose another option.` };
  if (first.mode === "once" && !fields.some((f) => f.position === SENDER))
    return {
      error:
        "Place your signature on the document (Fields), or choose another option.",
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
      askFirst: r.askFirst === true,
      /* the sender's boxes only when they sign once now; no company question = no company box to fill from it */
      fields: fields
        .filter((f) => first.mode === "once" || first.mode === "invite" || f.position === CLIENT)
        .map((f) =>
          !askCompany && f.fill === "company" ? { ...f, fill: null } : f,
        ),
      first: {
        mode: first.mode,
        name: first.name || null,
        title: first.title || null,
        drawn: first.mode === "once" && r.drawn === true,
        ...(first.mode === "invite" ? { email: first.email } : {}),
      },
      cc,
      slackChannel: slack || null,
    },
  };
}

/** The details the form asks for, checked. 0350: with a company question, they say whether they sign for
 *  themselves (their name goes where the company would) or a company (its name, and its UEN if they give it). */
export function readLinkDetails(
  raw: unknown,
  askCompany: boolean,
): { details: FormDetails } | { error: string } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const name = line(r.name, 120);
  const email = line(r.email, 200).toLowerCase();
  const forSelf = askCompany && r.signingFor === "self";
  const company = line(r.company, 120);
  const uen = line(r.uen, 20).toUpperCase().replace(/\s+/g, "");
  if (askCompany && !forSelf && company.length < 2)
    return {
      error:
        "Please enter your company's name (or choose Myself if you are signing for yourself).",
    };
  if (askCompany && !forSelf && uen && !/^[0-9A-Z]{8,10}$/.test(uen))
    return {
      error:
        "The UEN doesn't look right: it has 9 or 10 letters and numbers, e.g. 202107342D. You can leave it empty.",
    };
  if (name.length < 2) return { error: "Please enter your full name." };
  if (!EMAIL.test(email))
    return { error: "Please enter a valid email address." };
  if (!askCompany) return { details: { company: "", name, email } };
  if (forSelf) return { details: { company: name, name, email } };
  return {
    details: {
      company: uen ? `${company} (UEN ${uen})` : company,
      name,
      email,
    },
  };
}

/** The signer's boxes for one request: the sender's are left out (already drawn), company / email / name filled in. */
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

/** Where the sender's signature is drawn once ("once" only). */
export const senderSpots = (link: Pick<SignLink, "fields" | "first">) =>
  link.first.mode === "once"
    ? link.fields.filter((f) => f.position === SENDER)
    : [];
export const fdSpots = senderSpots;

/** Who the requests are from: Founders Doc, or the account that made the link. */
export const senderName = (link: Pick<SignLink, "owner" | "fromFd">) =>
  link.fromFd || !link.owner ? "Founders Doc" : link.owner.name;

/** "Already signed by Rachel Wong" on the link's page, or null when the sender doesn't sign. */
export function signedNote(
  link: Pick<SignLink, "first" | "owner" | "fromFd">,
): string | null {
  if (link.first.mode === "none" || link.first.mode === "invite") return null;
  const who =
    link.first.name || (link.owner && !link.fromFd ? link.owner.name : null);
  const from = senderName(link);
  return who && who !== from
    ? `Already signed by ${from} (${who})`
    : `Already signed by ${from}`;
}

/** 0350: "Founders Doc | Letter of Engagement" (not twice when the heading already says who it is from) */
export const tabTitle = (from: string, heading: string) =>
  heading.toLowerCase().startsWith(from.toLowerCase())
    ? heading
    : `${from} | ${heading}`;

/** 0350 (Rachel: "nice wording like thank you for engaging us"): the welcome when the link has no message of its own */
export function linkIntro(
  link: Pick<SignLink, "heading" | "owner" | "fromFd">,
): string {
  const doc = link.heading.replace(/^founders doc\s*[|·–-]\s*/i, "");
  return link.fromFd || !link.owner
    ? `Thank you for choosing to engage Founders Doc. Before we begin, please review and sign our ${doc}. It only takes about 2 minutes, and you can read every page before you sign.`
    : `${link.owner.name} has asked you to review and sign ${doc}. It only takes about 2 minutes, and you can read every page before you sign.`;
}

/** 0353: a link waiting for someone to sign once first can't be used yet */
export const waiting = (link: Pick<SignLink, "first">) => link.first.mode === "invite";

/** 0353: the boxes on the first signer's own request: their signature boxes, as signer 1 */
export const firstFields = (link: Pick<SignLink, "fields">): SignField[] =>
  link.fields
    .filter((f) => f.position === SENDER)
    .map((f) => {
      const { fill, ...box } = f;
      void fill;
      return { ...box, position: CLIENT, kind: "signature" as const };
    });

/** Each request's title: "Letter of Engagement – Acme Pte. Ltd." (or their name with no company). */
export const requestTitle = (link: Pick<SignLink, "title">, d: FormDetails) =>
  `${link.title} – ${(d.company || d.name).replace(/ \(UEN [^)]*\)$/, "")}`.slice(
    0,
    200,
  );

/** May this account change this link? Its owner; Founders Doc admins for links without one. */
export const canEdit = (
  link: Pick<SignLink, "owner">,
  me: { id: string } | null,
  admin: boolean,
) => (link.owner ? !!me && link.owner.id === me.id : admin);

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
    ...(s.fd
      ? [{ position: SENDER, kind: "signature" as const, ...s.fd }]
      : []),
  ];
  return {
    slug: form.slug,
    title: form.title,
    heading: form.heading,
    intro: form.intro,
    role: form.role,
    askCompany: true,
    askFirst: false,
    fields,
    first: s.fd
      ? {
          mode: "once",
          name: form.fdSignatory.name,
          title: form.fdSignatory.title,
        }
      : { mode: "none", name: null, title: null },
    owner: null,
    fromFd: true,
    cc: [],
    slackChannel: null,
    active: true,
    fileName: form.pdf.split("/").pop() ?? "document.pdf",
    pageCount: pages,
  };
}
