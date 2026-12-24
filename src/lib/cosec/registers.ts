import { current, isFormer } from "./checks";
import { heldBase } from "./shares";
import type { CosecCompany, CosecPerson } from "./types";

/**
 * The company's registers as tables (0370), for the Registers page, the
 * Excel download and the print view. Directors, secretaries and members come
 * from the People page; controllers and nominees are kept on their own.
 *
 *   Register of registrable controllers   s 386AF Companies Act 1967
 *   Register of nominee directors         s 386AKA
 *   Register of nominee shareholders      s 386ALA
 *
 * (Read on Singapore Statutes Online via the firm's statute tool, 10 Dec
 * 2026.) ID numbers and addresses stay on the statutory file, never here.
 * Pure.
 */

export type RegisterKey = "directors" | "secretaries" | "members" | "controllers" | "nomineeDirectors" | "nomineeShareholders";
export type Register = { key: RegisterKey; title: string; rule?: string; columns: string[]; rows: (string | number)[][]; editable: boolean; empty: string };

const d = (iso?: string) => iso ?? "";
const status = (ceased?: string) => (ceased ? "Ceased" : "Current");
const left = (p: CosecPerson) => p.ceased ?? (p.ceasedUndated ? "Date not on file" : "");

export function registersOf(c: CosecCompany): Register[] {
  const people = c.data.people ?? [];
  const officers = (re: RegExp) =>
    [...current(people), ...people.filter(isFormer)].filter((p) => re.test(p.role)).map((p) => [p.name, p.role, p.nationality ?? "", d(p.appointed), left(p), isFormer(p) ? "Ceased" : "Current"]);
  const issued = heldBase(c);
  return [
    { key: "directors", title: "Register of directors", columns: ["Name", "Position", "Nationality", "Appointed", "Ceased", "Status"], rows: officers(/director/i), editable: false, empty: "No directors on the file." },
    { key: "secretaries", title: "Register of secretaries", columns: ["Name", "Position", "Nationality", "Appointed", "Ceased", "Status"], rows: officers(/secretary/i), editable: false, empty: "No secretary on the file." },
    {
      key: "members",
      title: "Register of members",
      columns: ["Name", "Class", "Shares", "Holding (%)"],
      rows: (c.data.shareholders ?? []).map((h) => [h.name, h.class ?? "Ordinary", h.shares, issued ? Math.round((h.shares / issued) * 10000) / 100 : 0]),
      editable: false,
      empty: "No shareholders on the file.",
    },
    {
      key: "controllers",
      title: "Register of registrable controllers",
      rule: "s 386AF Companies Act",
      columns: ["Name", "Type", "Nature of control", "From", "Ceased", "Confirmed by controller"],
      rows: (c.data.controllers ?? []).map((x) => [x.name, x.kind, x.nature ?? "", d(x.since), d(x.ceased), x.confirmed ? "Yes" : "Not yet confirmed"]),
      editable: true,
      empty: "No controller entered yet.",
    },
    {
      key: "nomineeDirectors",
      title: "Register of nominee directors",
      rule: "s 386AKA Companies Act",
      columns: ["Director", "Nominator", "From", "Ceased", "Status"],
      rows: (c.data.nomineeDirectors ?? []).map((x) => [x.director, x.nominator, d(x.since), d(x.ceased), status(x.ceased)]),
      editable: true,
      empty: "No nominee director. If none of the directors is a nominee, the register stays empty.",
    },
    {
      key: "nomineeShareholders",
      title: "Register of nominee shareholders",
      rule: "s 386ALA Companies Act",
      columns: ["Shareholder", "Nominator", "Shares", "From", "Ceased", "Status"],
      rows: (c.data.nomineeShareholders ?? []).map((x) => [x.shareholder, x.nominator, x.shares ?? "", d(x.since), d(x.ceased), status(x.ceased)]),
      editable: true,
      empty: "No nominee shareholder. If no shareholder holds for someone else, the register stays empty.",
    },
  ];
}

/** { "Register of directors": [{Name: …}], … } for the Excel file (one sheet per register). */
export function registerTables(c: CosecCompany): Record<string, Record<string, string | number>[]> {
  return Object.fromEntries(registersOf(c).map((r) => [r.title.replace(/^Register of /, "").replace(/^./, (x) => x.toUpperCase()), r.rows.length ? r.rows.map((row) => Object.fromEntries(r.columns.map((col, i) => [col, row[i]]))) : [Object.fromEntries(r.columns.map((col) => [col, ""]))]]));
}

const esc = (v: string | number) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A plain page of every register, to print or save as PDF from the browser. */
export function registersHtml(c: CosecCompany, asAt: string): string {
  const body = registersOf(c)
    .map(
      (r) =>
        `<h2>${esc(r.title)}${r.rule ? ` <small>(${esc(r.rule)})</small>` : ""}</h2>` +
        (r.rows.length
          ? `<table><thead><tr>${r.columns.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${r.rows.map((row) => `<tr>${row.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
          : `<p class="none">Nil.</p>`),
    )
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(c.name)} – Registers</title><style>body{font:13px/1.5 Arial,Helvetica,sans-serif;color:#141416;margin:32px}h1{font-size:20px;margin:0}p.meta{color:#555;margin:4px 0 20px}h2{font-size:14px;margin:22px 0 6px}h2 small{font-weight:400;color:#666}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:5px 8px;text-align:left;vertical-align:top}th{background:#f0f0ee;font-size:11.5px}p.none{color:#666;margin:0}p.foot{margin-top:26px;color:#666;font-size:11.5px}@media print{body{margin:12mm}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid}}</style></head><body><h1>${esc(c.name)}</h1><p class="meta">${c.uen ? `UEN ${esc(c.uen)} · ` : ""}Registers as at ${esc(asAt)}</p>${body}<p class="foot">Prepared by Founders Doc as company secretary. Identification numbers and addresses are kept on the statutory file.</p></body></html>`;
}
