import { plusYear } from "./billing";
import type { CosecRules } from "./types";
import type { CosecCompany, CosecController, CosecDeadlineKind, CosecDocument, CosecInvoice, CosecNomineeDirector, CosecNomineeShareholder, CosecParty, CosecPerson, CosecRequest, CosecRequestStatus, CosecShareholder } from "./types";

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

export function markFilingDone(c: C, fye: string, kind: Kind, done: string, note?: string, ref?: string): C {
  need(isDate(done), "Choose the date it was done.");
  const filings = [...otherFilings(c, fye, kind), { fye, kind, done, note: clean(note), ref: clean(ref) }];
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

/** Whose move it is on an open filing: the client's ("on you") or Founders Doc's. Keeps its note and flag. */
export function setWaitingOn(c: C, fye: string, kind: Kind, who: CosecParty, note?: string): C {
  const was = (c.data.filings ?? []).find((f) => f.fye === fye && f.kind === kind);
  need(!was?.done, "That filing is already done.");
  const filings = [...otherFilings(c, fye, kind), { ...was, fye, kind, waitingOn: who, note: clean(note) ?? was?.note }];
  return log({ ...c, data: { ...c.data, filings } }, `${KIND_NAME[kind]} – ${fyOf(fye)}: waiting on ${who === "client" ? "the client" : "Founders Doc"}`);
}

/** An extension of time for a filing: the new due date (empty: back to the usual date). */
export function setExtension(c: C, fye: string, kind: Kind, to: string, note?: string): C {
  const was = (c.data.filings ?? []).find((f) => f.fye === fye && f.kind === kind);
  need(!was?.done, "That filing is already done.");
  need(!to || isDate(to), "Choose the new due date.");
  const filings = [...otherFilings(c, fye, kind), { ...was, fye, kind, extendedTo: to || undefined, note: clean(note) ?? was?.note }];
  return log({ ...c, data: { ...c.data, filings } }, to ? `${KIND_NAME[kind]} – ${fyOf(fye)}: extension of time to ${to}` : `${KIND_NAME[kind]} – ${fyOf(fye)}: extension removed`);
}

/** The filings this company does not make (no AGM under s 175A, no ECI under the IRAS waiver). */
export function setRules(c: C, rules: CosecRules): C {
  const next: CosecRules = { noAgm: rules.noAgm || undefined, noEci: rules.noEci || undefined };
  const was = c.data.rules ?? {};
  const changed = [next.noAgm !== (was.noAgm || undefined) ? `AGM ${next.noAgm ? "not held (s 175A)" : "held again"}` : "", next.noEci !== (was.noEci || undefined) ? `ECI ${next.noEci ? "not filed (waiver)" : "filed again"}` : ""].filter(Boolean);
  const out = { ...c, data: { ...c.data, rules: next.noAgm || next.noEci ? next : undefined } };
  return changed.length ? log(out, `Filing rules changed: ${changed.join("; ")}`) : out;
}

/**
 * Who made a change, as initials from their login ("hong.lam@…" → "HL"), for
 * the team's eyes: the client's history never carries a staff name or email.
 */
export function actorOf(email?: string | null): string {
  const parts = (email ?? "").split("@")[0].split(/[^a-zA-Z]+/).filter(Boolean);
  if (!parts.length) return "FD";
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
}
/** Mark the history lines a change added with who made it. */
export function signNew(before: C, after: C, by: string): C {
  const old = new Set(before.data.history ?? []);
  const history = (after.data.history ?? []).map((e) => (old.has(e) || e.by ? e : { ...e, by }));
  return { ...after, data: { ...after.data, history } };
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
  need(!d.path || FILE_PATH.test(d.path), "That file's place in storage is not valid.");
  /* 0374: a document that came with an email keeps where its file is and which email it came with. `teamOnly` is never saved: a document the client must not see is not kept on the client's file at all. */
  return { title: title as string, folder: clean(d.folder) ?? "Other", date: d.date || undefined, href, signed: d.signed || d.status === "signed" || undefined, received: d.received && isDate(d.received) ? d.received : undefined, status: d.status === "draft" || d.status === "signed" ? d.status : undefined, family: clean(d.family), path: d.path || undefined, emailId: d.emailId || undefined, sha256: d.sha256 && /^[0-9a-f]{64}$/.test(d.sha256) ? d.sha256 : undefined };
}

/** Where a file sits in the dashboard's private storage: <client>/<id>/<n>-<name>. */
export const FILE_PATH = /^[a-z0-9-]{2,40}\/[0-9a-f-]{36}\/\d{1,2}-[\w.\- ]{1,130}$/;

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

/**
 * 0374: the documents that came with emails shown to the client, or files the
 * team uploaded. One history line for the lot. A document already on the file
 * (same place in storage) is not added twice.
 */
export function addDocuments(c: C, docs: CosecDocument[], note?: string): C {
  const have = new Set((c.data.documents ?? []).map((d) => d.path).filter(Boolean));
  const fresh = docs.filter((d) => !d.teamOnly && !(d.path && have.has(d.path))).map(checkDoc);
  if (!fresh.length) return c;
  return log({ ...c, data: { ...c.data, documents: [...(c.data.documents ?? []), ...fresh] } }, note ?? (fresh.length === 1 ? `Document added: ${fresh[0].title}` : `${fresh.length} documents added`));
}

/** An email goes back to "team only": the documents that came with it leave the client's file (the files stay in storage). */
export function removeEmailDocuments(c: C, emailId: string): C {
  const documents = (c.data.documents ?? []).filter((d) => d.emailId !== emailId);
  return documents.length === (c.data.documents ?? []).length ? c : { ...c, data: { ...c.data, documents } };
}

/* ── Emails (0374) ───────────────────────────────────────────────────── */

/** The client's own addresses or domains: "name@client.com", "@client.com" or "client.com", one per line. */
export function setClientEmails(c: C, lines: string[]): C {
  const list = Array.from(new Set(lines.map((x) => x.trim().toLowerCase()).filter(Boolean)));
  for (const x of list) {
    need(/^(@?[a-z0-9-]+(\.[a-z0-9-]+)+|[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)+)$/.test(x), `“${x}” is not an email address or a domain.`);
    need(!/(^|@)foundersdoc\.com$/.test(x), "Founders Doc's own addresses are not the client's.");
    need(!/(^|@)(gmail|outlook|hotmail|yahoo|icloud|live|proton|protonmail)\.[a-z.]+$/.test(x) || /^[^@]+@/.test(x), `“${x}” is a public email service: add the person's full address instead.`);
  }
  need(list.length <= 40, "That is too many addresses.");
  return log({ ...c, data: { ...c.data, clientEmails: list.length ? list : undefined } }, list.length ? "Client email addresses updated" : "Client email addresses cleared");
}

export function setEsopCard(c: C, on: boolean): C {
  return { ...c, data: { ...c.data, esopCard: on || undefined } };
}

/** 0383: the short name the client is known by, used in email subjects ("FD x Acme Cosec"). */
export function setShortName(c: C, name: string): C {
  const v = clean(name);
  need(!v || v.length <= 40, "Keep the short name to 40 characters.");
  const { shortName: _was, ...data } = c.data;
  void _was;
  return log({ ...c, data: v ? { ...data, shortName: v } : data }, v ? `Short name for emails set: ${v}` : "Short name for emails cleared");
}

/** 0376: "More from Founders Doc" on the Overview. On unless switched off, so only "off" is kept on the file. */
export function setPromos(c: C, on: boolean): C {
  const { promos: _was, ...data } = c.data;
  void _was;
  return { ...c, data: on ? data : { ...data, promos: false } };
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
  return { number: number as string, description: clean(inv.description) ?? "Cosec services", amount: Math.round(inv.amount * 100) / 100, currency: inv.currency ?? "SGD", issued: inv.issued, due: inv.due, paid: inv.paid || undefined, paidUndated: !inv.paid && inv.paidUndated ? true : undefined };
}

export function addInvoice(c: C, inv: CosecInvoice): C {
  const x = checkInvoice(inv);
  need(!(c.data.invoices ?? []).some((i) => i.number.toLowerCase() === x.number.toLowerCase()), `${x.number} is already on the file.`);
  return log({ ...c, data: { ...c.data, invoices: [...(c.data.invoices ?? []), x] } }, `Invoice ${x.number} sent`, x.issued);
}

/** 0411: the retainer invoiced: the invoice is added, and the next billing date moves on a year. */
export function billRetainer(c: C, inv: CosecInvoice): C {
  const r = c.data.retainer;
  need(r?.nextBilling, "Set the retainer's next billing date in Settings first.");
  const x = addInvoice(c, inv);
  const issued = x.data.invoices![x.data.invoices!.length - 1].issued;
  return { ...x, data: { ...x.data, retainer: { ...r!, lastBilled: issued, nextBilling: plusYear(r!.nextBilling!) } } };
}

/** 0411: a completed request's fee invoiced: the invoice is added and the request remembers it. */
export function billRequest(c: C, id: string, inv: CosecInvoice): C {
  const k = (c.data.requests ?? []).findIndex((q) => q.id === id);
  need(k >= 0, "That request is no longer on the file.");
  const x = addInvoice(c, inv);
  const number = x.data.invoices![x.data.invoices!.length - 1].number;
  const requests = [...(x.data.requests ?? [])];
  requests[k] = { ...requests[k], invoice: number };
  return { ...x, data: { ...x.data, requests } };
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
  invoices[i] = { ...inv, paid, paidUndated: undefined };
  return log({ ...c, data: { ...c.data, invoices } }, `Invoice ${inv.number} paid`, paid);
}

export function markInvoiceUnpaid(c: C, i: number): C {
  const inv = at(c.data.invoices, i, "invoice");
  const invoices = [...(c.data.invoices ?? [])];
  invoices[i] = { ...inv, paid: undefined, paidUndated: undefined };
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
  return { name: name as string, role: role as string, appointed: p.appointed || undefined, ceased: p.ceased || undefined, ceasedUndated: !p.ceased && p.ceasedUndated ? true : undefined, nationality: clean(p.nationality), resident: p.resident };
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
  people[i] = { ...p, ceased, ceasedUndated: undefined };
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
  retainer?: { period: string; renews?: string; covers?: string[]; fee?: number; nextBilling?: string; lastBilled?: string };
};

export function updateDetails(c: C, d: Details): C {
  const name = clean(d.name);
  need(name, "The company name is missing.");
  need(/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(d.fye), "Choose the financial year end.");
  need(!d.incorporated || isDate(d.incorporated), "Choose the date of incorporation.");
  need(!d.uen || /^[0-9A-Z]{9,10}$/.test(d.uen.trim().toUpperCase()), "The UEN should be 9 or 10 letters and numbers.");
  const period = clean(d.retainer?.period);
  /* 0411: the fee and the billing dates */
  const fee = d.retainer?.fee;
  need(fee === undefined || (Number.isFinite(fee) && fee >= 0 && fee < 1_000_000), "The retainer fee should be an amount in S$.");
  need(!d.retainer?.nextBilling || isDate(d.retainer.nextBilling), "Choose the next billing date.");
  need(!d.retainer?.lastBilled || isDate(d.retainer.lastBilled), "Choose the last billing date.");
  const retainer = period
    ? {
        period,
        renews: clean(d.retainer?.renews),
        covers: (d.retainer?.covers ?? []).map((x) => clean(x)).filter((x): x is string => !!x),
        ...(fee !== undefined ? { fee } : {}),
        ...(d.retainer?.nextBilling ? { nextBilling: d.retainer.nextBilling } : {}),
        ...(d.retainer?.lastBilled ? { lastBilled: d.retainer.lastBilled } : {}),
      }
    : undefined;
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

/* ── Requests (0370) ─────────────────────────────────────────────────── */

const NEXT: Partial<Record<CosecRequestStatus, CosecRequestStatus>> = { received: "in_progress", in_progress: "signing", signing: "filed" };
const STAGE_NAME: Record<CosecRequestStatus, string> = { received: "received", in_progress: "in progress", signing: "sent for signing", filed: "completed", cancelled: "cancelled" };
const findRequest = (c: C, id: string) => {
  const i = (c.data.requests ?? []).findIndex((r) => r.id === id);
  need(i >= 0, "That request is no longer on the file. Reload the page.");
  return i;
};
const feeOf = (fee?: number) => {
  need(fee === undefined || (Number.isFinite(fee) && fee >= 0), "The fee is not a number.");
  return fee === undefined ? undefined : Math.round(fee * 100) / 100;
};

export type NewRequest = { kind: string; title?: string; detail?: string; fee?: number; opened: string; waitingOn?: CosecParty };

export function addRequest(c: C, r: NewRequest): C {
  const kind = clean(r.kind);
  need(kind, "Choose what the request is for.");
  need(isDate(r.opened), "Choose the date it was received.");
  const n = Math.max(0, ...(c.data.requests ?? []).map((x) => Number(x.id.replace(/\D/g, "")) || 0)) + 1;
  const req: CosecRequest = { id: `R-${String(n).padStart(4, "0")}`, kind: kind as string, title: clean(r.title) ?? (kind as string), detail: clean(r.detail), status: "received", waitingOn: r.waitingOn ?? "fd", fee: feeOf(r.fee), opened: r.opened };
  return log({ ...c, data: { ...c.data, requests: [...(c.data.requests ?? []), req] } }, `Request ${req.id} received: ${req.title}`, r.opened);
}

export function updateRequest(c: C, id: string, r: { title: string; detail?: string; fee?: number; waitingOn: CosecParty }): C {
  const i = findRequest(c, id);
  const title = clean(r.title);
  need(title, "Add a short title.");
  const requests = [...(c.data.requests ?? [])];
  requests[i] = { ...requests[i], title: title as string, detail: clean(r.detail), fee: feeOf(r.fee), waitingOn: r.waitingOn, updated: todaySg() };
  return { ...c, data: { ...c.data, requests } };
}

/** On to the next step: received → in progress → with the client for signing → completed. */
export function advanceRequest(c: C, id: string, date: string, ref?: string): C {
  const i = findRequest(c, id);
  const was = (c.data.requests ?? [])[i];
  const status = NEXT[was.status];
  need(status, "That request is already closed.");
  need(isDate(date), "Choose the date.");
  const requests = [...(c.data.requests ?? [])];
  requests[i] = { ...was, status: status as CosecRequestStatus, waitingOn: status === "signing" ? "client" : "fd", updated: date, ...(status === "filed" ? { closed: date, ref: clean(ref) } : {}) };
  return log({ ...c, data: { ...c.data, requests } }, `Request ${was.id} ${STAGE_NAME[status as CosecRequestStatus]}: ${was.title}`, date);
}

export function cancelRequest(c: C, id: string, date: string): C {
  const i = findRequest(c, id);
  const was = (c.data.requests ?? [])[i];
  need(was.status !== "filed" && was.status !== "cancelled", "That request is already closed.");
  need(isDate(date), "Choose the date.");
  const requests = [...(c.data.requests ?? [])];
  requests[i] = { ...was, status: "cancelled", closed: date };
  return log({ ...c, data: { ...c.data, requests } }, `Request ${was.id} cancelled: ${was.title}`, date);
}

/* ── Registers kept by the company (0370) ────────────────────────────── */

const dates = (since?: string, ceased?: string) => {
  need(!since || isDate(since), "Choose the start date.");
  need(!ceased || isDate(ceased), "Choose the end date.");
  need(!since || !ceased || ceased >= since, "The end date is before the start date.");
  return { since: since || undefined, ceased: ceased || undefined };
};
function put<T>(list: T[] | undefined, i: number | null, x: T, what: string): T[] {
  const out = [...(list ?? [])];
  if (i === null) out.push(x);
  else {
    at(list, i, what);
    out[i] = x;
  }
  return out;
}

/** Add (i = null) or change an entry in the register of registrable controllers. */
export function saveController(c: C, i: number | null, x: CosecController): C {
  const name = clean(x.name);
  need(name, "Add the controller's name.");
  const entry: CosecController = { name: name as string, kind: x.kind === "Corporate" ? "Corporate" : "Individual", nature: clean(x.nature), ...dates(x.since, x.ceased), confirmed: x.confirmed || undefined };
  const next = { ...c, data: { ...c.data, controllers: put(c.data.controllers, i, entry, "controller") } };
  return i === null ? log(next, `Register of controllers: ${entry.name} entered`, entry.since) : next;
}
export function saveNomineeDirector(c: C, i: number | null, x: CosecNomineeDirector): C {
  const director = clean(x.director);
  const nominator = clean(x.nominator);
  need(director, "Choose the director.");
  need(nominator, "Add who they act for (the nominator).");
  const entry: CosecNomineeDirector = { director: director as string, nominator: nominator as string, ...dates(x.since, x.ceased) };
  const next = { ...c, data: { ...c.data, nomineeDirectors: put(c.data.nomineeDirectors, i, entry, "entry") } };
  return i === null ? log(next, `Register of nominee directors: ${entry.director} entered`, entry.since) : next;
}
export function saveNomineeShareholder(c: C, i: number | null, x: CosecNomineeShareholder): C {
  const shareholder = clean(x.shareholder);
  const nominator = clean(x.nominator);
  need(shareholder, "Choose the shareholder.");
  need(nominator, "Add who they hold the shares for (the nominator).");
  need(x.shares === undefined || (Number.isInteger(x.shares) && x.shares > 0), "The number of shares must be a whole number.");
  const entry: CosecNomineeShareholder = { shareholder: shareholder as string, nominator: nominator as string, shares: x.shares, ...dates(x.since, x.ceased) };
  const next = { ...c, data: { ...c.data, nomineeShareholders: put(c.data.nomineeShareholders, i, entry, "entry") } };
  return i === null ? log(next, `Register of nominee shareholders: ${entry.shareholder} entered`, entry.since) : next;
}
/** Take an entry off a register (entered by mistake). To end one, give it an end date instead. */
export function removeRegisterEntry(c: C, register: "controllers" | "nomineeDirectors" | "nomineeShareholders", i: number): C {
  at(c.data[register] as unknown[] | undefined, i, "entry");
  return { ...c, data: { ...c.data, [register]: (c.data[register] as unknown[]).filter((_, k) => k !== i) } };
}

/** Archive a client (Founders Doc no longer secretary) or make it live again. Nothing is deleted. */
export function setArchived(c: C, on: boolean, date = todaySg()): C {
  return log({ ...c, status: on ? "Archived" : "Live" }, on ? "Client archived" : "Client made live again", date);
}
