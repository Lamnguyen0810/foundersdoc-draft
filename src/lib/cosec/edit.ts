import type { CosecCompany, CosecDeadlineKind, CosecDocument, CosecInvoice, CosecPerson, CosecShareholder } from "./types";

/**
 * The team's changes to a client's file (0368), as pure functions: the file
 * in, the changed file out, with a line in the history where the client would
 * want to see it. A change that makes no sense throws an Error whose message
 * is shown to the team as it is. Tested without a database.
 */

type C = CosecCompany;
type Kind = CosecDeadlineKind;

export const todaySg = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const need = (ok: unknown, message: string) => {
  if (!ok) throw new Error(message);
};
const clean = (s?: string) => (s && s.trim() ? s.trim().replace(/\s+/g, " ").slice(0, 300) : undefined);
const log = (c: C, text: string, date = todaySg()): C => ({ ...c, data: { ...c.data, history: [...(c.data.history ?? []), { date, text }] } });
const at = <T,>(list: T[] | undefined, i: number, what: string): T => {
  const x = list?.[i];
  need(x !== undefined, `That ${what} is no longer on the file. Reload the page.`);
  return x as T;
};

/* ── Filings ─────────────────────────────────────────────────────────── */

const KIND_NAME: Record<Kind, string> = { eci: "ECI", agm: "AGM", ar: "Annual return", tax: "Form C-S / C", renewal: "Renewal" };
const fyOf = (fye: string) => `FY${fye.slice(0, 4)}`;
const otherFilings = (c: C, fye: string, kind: Kind) => (c.data.filings ?? []).filter((f) => !(f.fye === fye && f.kind === kind));

export function markFilingDone(c: C, fye: string, kind: Kind, done: string, note?: string): C {
  need(isDate(done), "Choose the date it was done.");
  const filings = [...otherFilings(c, fye, kind), { fye, kind, done, note: clean(note) }];
  return log({ ...c, data: { ...c.data, filings } }, `${KIND_NAME[kind]} – ${fyOf(fye)} done`, done);
}

export function markNotRequired(c: C, fye: string, kind: Kind, date: string, note?: string): C {
  need(isDate(date), "Choose the date.");
  const filings = [...otherFilings(c, fye, kind), { fye, kind, done: date, notRequired: true, note: clean(note) ?? "Not required" }];
  return log({ ...c, data: { ...c.data, filings } }, `${KIND_NAME[kind]} – ${fyOf(fye)}: not required`, date);
}

/** Flag a filing "To confirm" (or clear the flag), without marking it done. */
export function setToConfirm(c: C, fye: string, kind: Kind, on: boolean, note?: string): C {
  const filings = otherFilings(c, fye, kind);
  if (on) filings.push({ fye, kind, check: true, note: clean(note) });
  return { ...c, data: { ...c.data, filings } };
}

/** Undo "done" or "not required": the deadline counts again. */
export function reopenFiling(c: C, fye: string, kind: Kind): C {
  return log({ ...c, data: { ...c.data, filings: otherFilings(c, fye, kind) } }, `${KIND_NAME[kind]} – ${fyOf(fye)} reopened`);
}

/* ── Documents ───────────────────────────────────────────────────────── */

function checkDoc(d: CosecDocument): CosecDocument {
  const title = clean(d.title);
  need(title, "Add the document's name.");
  const href = clean(d.href);
  need(!href || /^https:\/\/\S+$/.test(href), "The link must start with https://");
  need(!d.date || isDate(d.date), "Choose the document's date.");
  return { title: title as string, folder: clean(d.folder) ?? "Other", date: d.date || undefined, href, signed: d.signed || undefined };
}

export function addDocument(c: C, d: CosecDocument): C {
  const doc = checkDoc(d);
  return log({ ...c, data: { ...c.data, documents: [...(c.data.documents ?? []), doc] } }, `Document added: ${doc.title}`);
}

export function updateDocument(c: C, i: number, d: CosecDocument): C {
  at(c.data.documents, i, "document");
  const documents = [...(c.data.documents ?? [])];
  documents[i] = checkDoc(d);
  return { ...c, data: { ...c.data, documents } };
}

export function removeDocument(c: C, i: number): C {
  const doc = at(c.data.documents, i, "document");
  return log({ ...c, data: { ...c.data, documents: (c.data.documents ?? []).filter((_, k) => k !== i) } }, `Document removed: ${doc.title}`);
}

/* ── Invoices ────────────────────────────────────────────────────────── */

function checkInvoice(inv: CosecInvoice): CosecInvoice {
  const number = clean(inv.number);
  need(number, "Add the invoice number.");
  need(Number.isFinite(inv.amount) && inv.amount > 0, "Add the amount.");
  need(isDate(inv.issued) && isDate(inv.due), "Choose the issue and due dates.");
  need(inv.due >= inv.issued, "The due date is before the issue date.");
  need(!inv.paid || isDate(inv.paid), "Choose the date it was paid.");
  return { number: number as string, description: clean(inv.description) ?? "Cosec services", amount: Math.round(inv.amount * 100) / 100, currency: inv.currency ?? "SGD", issued: inv.issued, due: inv.due, paid: inv.paid || undefined };
}

export function addInvoice(c: C, inv: CosecInvoice): C {
  const x = checkInvoice(inv);
  need(!(c.data.invoices ?? []).some((i) => i.number.toLowerCase() === x.number.toLowerCase()), `${x.number} is already on the file.`);
  return log({ ...c, data: { ...c.data, invoices: [...(c.data.invoices ?? []), x] } }, `Invoice ${x.number} sent`, x.issued);
}

export function updateInvoice(c: C, i: number, inv: CosecInvoice): C {
  at(c.data.invoices, i, "invoice");
  const x = checkInvoice(inv);
  need(!(c.data.invoices ?? []).some((v, k) => k !== i && v.number.toLowerCase() === x.number.toLowerCase()), `${x.number} is already on the file.`);
  const invoices = [...(c.data.invoices ?? [])];
  invoices[i] = x;
  return { ...c, data: { ...c.data, invoices } };
}

export function markInvoicePaid(c: C, i: number, paid: string): C {
  const inv = at(c.data.invoices, i, "invoice");
  need(isDate(paid), "Choose the date it was paid.");
  const invoices = [...(c.data.invoices ?? [])];
  invoices[i] = { ...inv, paid };
  return log({ ...c, data: { ...c.data, invoices } }, `Invoice ${inv.number} paid`, paid);
}

export function markInvoiceUnpaid(c: C, i: number): C {
  const inv = at(c.data.invoices, i, "invoice");
  const invoices = [...(c.data.invoices ?? [])];
  invoices[i] = { ...inv, paid: undefined };
  return { ...c, data: { ...c.data, invoices } };
}

export function removeInvoice(c: C, i: number): C {
  const inv = at(c.data.invoices, i, "invoice");
  return log({ ...c, data: { ...c.data, invoices: (c.data.invoices ?? []).filter((_, k) => k !== i) } }, `Invoice ${inv.number} cancelled`);
}

/* ── People and shares ───────────────────────────────────────────────── */

function checkPerson(p: CosecPerson): CosecPerson {
  const name = clean(p.name);
  const role = clean(p.role);
  need(name, "Add the person's name.");
  need(role, "Choose the role.");
  need(!p.appointed || isDate(p.appointed), "Choose the date of appointment.");
  return { name: name as string, role: role as string, appointed: p.appointed || undefined, ceased: p.ceased || undefined, nationality: clean(p.nationality), resident: p.resident };
}

export function addPerson(c: C, p: CosecPerson): C {
  const x = checkPerson(p);
  return log({ ...c, data: { ...c.data, people: [...(c.data.people ?? []), x] } }, `${x.name} appointed ${x.role.toLowerCase()}`, x.appointed);
}

export function updatePerson(c: C, i: number, p: CosecPerson): C {
  at(c.data.people, i, "person");
  const people = [...(c.data.people ?? [])];
  people[i] = checkPerson(p);
  return { ...c, data: { ...c.data, people } };
}

/** Resigned or removed: kept on the file as a former officer. */
export function ceasePerson(c: C, i: number, ceased: string): C {
  const p = at(c.data.people, i, "person");
  need(isDate(ceased), "Choose the date they left office.");
  need(!p.appointed || ceased >= p.appointed, "They left before they were appointed.");
  const people = [...(c.data.people ?? [])];
  people[i] = { ...p, ceased };
  return log({ ...c, data: { ...c.data, people } }, `${p.name} ceased as ${p.role.toLowerCase()}`, ceased);
}

/** Taken off the file altogether (entered by mistake): no history line. */
export function removePerson(c: C, i: number): C {
  at(c.data.people, i, "person");
  return { ...c, data: { ...c.data, people: (c.data.people ?? []).filter((_, k) => k !== i) } };
}

function checkHolder(h: CosecShareholder): CosecShareholder {
  const name = clean(h.name);
  need(name, "Add the shareholder's name.");
  need(Number.isInteger(h.shares) && h.shares > 0, "Add the number of shares (a whole number).");
  return { name: name as string, shares: h.shares, class: clean(h.class) ?? "Ordinary" };
}

export function addShareholder(c: C, h: CosecShareholder): C {
  const x = checkHolder(h);
  return log({ ...c, data: { ...c.data, shareholders: [...(c.data.shareholders ?? []), x] } }, `Shareholder added: ${x.name} (${x.shares.toLocaleString("en-SG")} shares)`);
}

export function updateShareholder(c: C, i: number, h: CosecShareholder): C {
  at(c.data.shareholders, i, "shareholder");
  const shareholders = [...(c.data.shareholders ?? [])];
  shareholders[i] = checkHolder(h);
  return { ...c, data: { ...c.data, shareholders } };
}

export function removeShareholder(c: C, i: number): C {
  const h = at(c.data.shareholders, i, "shareholder");
  return log({ ...c, data: { ...c.data, shareholders: (c.data.shareholders ?? []).filter((_, k) => k !== i) } }, `Shareholder removed: ${h.name}`);
}

/* ── History and the company's details ───────────────────────────────── */

export function addNote(c: C, text: string, date: string): C {
  const t = clean(text);
  need(t, "Write what happened.");
  need(isDate(date), "Choose the date.");
  return log(c, t as string, date);
}

export function removeNote(c: C, i: number): C {
  at(c.data.history, i, "entry");
  return { ...c, data: { ...c.data, history: (c.data.history ?? []).filter((_, k) => k !== i) } };
}

export type Details = Pick<C, "name" | "uen" | "incorporated" | "companyType" | "registeredOffice" | "fye" | "status" | "tag"> & {
  retainer?: { period: string; renews?: string; covers?: string[] };
};

export function updateDetails(c: C, d: Details): C {
  const name = clean(d.name);
  need(name, "The company name is missing.");
  need(/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(d.fye), "Choose the financial year end.");
  need(!d.incorporated || isDate(d.incorporated), "Choose the date of incorporation.");
  need(!d.uen || /^[0-9A-Z]{9,10}$/.test(d.uen.trim().toUpperCase()), "The UEN should be 9 or 10 letters and numbers.");
  const period = clean(d.retainer?.period);
  const retainer = period ? { period, renews: clean(d.retainer?.renews), covers: (d.retainer?.covers ?? []).map((x) => clean(x)).filter((x): x is string => !!x) } : undefined;
  const next: C = {
    ...c,
    name: name as string,
    uen: clean(d.uen)?.toUpperCase(),
    incorporated: d.incorporated || undefined,
    companyType: clean(d.companyType),
    registeredOffice: clean(d.registeredOffice),
    fye: d.fye,
    status: clean(d.status),
    tag: clean(d.tag),
    data: { ...c.data, retainer },
  };
  const changed: string[] = [];
  if (next.registeredOffice !== c.registeredOffice) changed.push("registered office");
  if (next.fye !== c.fye) changed.push("financial year end");
  if (next.name !== c.name) changed.push("name");
  return changed.length ? log(next, `Company details updated: ${changed.join(", ")}`) : next;
}

/** Archive a client (Founders Doc no longer secretary) or make it live again. Nothing is deleted. */
export function setArchived(c: C, on: boolean, date = todaySg()): C {
  return log({ ...c, status: on ? "Archived" : "Live" }, on ? "Client archived" : "Client made live again", date);
}
