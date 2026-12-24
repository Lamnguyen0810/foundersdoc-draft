import { deadlinesFor, forViewer } from "./deadlines";
import type { CosecCompany } from "./types";
import { isFormer } from "./checks";

/**
 * "Search anything" on a client's file (0371): its pages, people, documents,
 * requests, invoices and filings, and (for the team) the other clients.
 * Every word typed must be found. Pure.
 */

export type Hit = { group: "Pages" | "People" | "Documents" | "Requests" | "Invoices" | "Filings" | "Clients"; label: string; sub?: string; href: string };
export type OtherClient = { slug: string; name: string; uen?: string };

const PAGES: [string, string, string][] = [
  ["Overview", "", "home summary"],
  ["Deadlines and filings", "/deadlines", "agm annual return eci tax form c-s calendar due"],
  ["Requests", "/requests", "changes tickets appoint resign transfer"],
  ["People and shares", "/people", "directors secretary officers shareholders members"],
  ["Registers", "/registers", "controllers rorc nominee directors shareholders members download excel pdf"],
  ["Documents", "/documents", "files bizfile resolutions financial statements"],
  ["Emails", "/emails", "email mail correspondence thread attachments"],
  ["Billing", "/billing", "invoices retainer fees paid outstanding"],
  ["History", "/history", "activity log timeline"],
  ["Settings", "/settings", "company details fye financial year end retainer archive"],
];

export function searchFile(c: CosecCompany, query: string, today: string, opts: { team?: boolean; self?: boolean; others?: OtherClient[]; limit?: number } = {}): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (...text: (string | undefined)[]) => {
    const t = text.filter(Boolean).join(" ").toLowerCase();
    return words.every((w) => t.includes(w));
  };
  const base = `/cosec/${c.slug}`;
  const out: Hit[] = [];
  for (const [label, path, more] of PAGES) if ((path !== "/settings" || opts.team) && has(label, more)) out.push({ group: "Pages", label, href: `${base}${path}` });
  for (const p of c.data.people ?? []) if (has(p.name, p.role)) out.push({ group: "People", label: p.name, sub: isFormer(p) ? `Former ${p.role.toLowerCase()}` : p.role, href: `${base}/people` });
  for (const h of c.data.shareholders ?? []) if (has(h.name, "shareholder member")) out.push({ group: "People", label: h.name, sub: `Shareholder · ${h.shares.toLocaleString("en-SG")} shares`, href: `${base}/people` });
  for (const d of c.data.documents ?? []) if (has(d.title, d.folder)) out.push({ group: "Documents", label: d.title, sub: d.folder, href: d.href && /^https:\/\//.test(d.href) ? d.href : `${base}/documents` });
  for (const r of c.data.requests ?? []) if (has(r.id, r.title, r.kind, r.detail)) out.push({ group: "Requests", label: `${r.id} · ${r.title}`, sub: r.status.replace("_", " "), href: `${base}/requests` });
  for (const i of c.data.invoices ?? []) if (has(i.number, i.description, "invoice")) out.push({ group: "Invoices", label: i.number, sub: i.description, href: `${base}/billing` });
  for (const d of forViewer(deadlinesFor(c, today), !!opts.team || !!opts.self)) if (has(d.title, d.note, d.status)) out.push({ group: "Filings", label: d.title, sub: `Due ${d.due}${d.status === "done" ? " · done" : ""}`, href: `${base}/deadlines` });
  for (const o of opts.others ?? []) if (o.slug !== c.slug && has(o.name, o.uen)) out.push({ group: "Clients", label: o.name, sub: o.uen ? `UEN ${o.uen}` : undefined, href: `/cosec/${o.slug}` });
  return out.slice(0, opts.limit ?? 24);
}
