import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import PizZip from "pizzip";
import { fillPrecedent } from "./precedent-fill";
import { PRECEDENTS, holderPairs, precedentAddress } from "./precedents";
import { addDocuments } from "./edit";
import { sha256Hex } from "../../app/cosec/ui/upload";
import type { CosecCompany } from "./types";

/* Made-up company and people only. */
const co: CosecCompany = {
  slug: "zarvo",
  name: "Zarvo Pay Pte. Ltd.",
  uen: "202400001A",
  registeredOffice: "21 Marlow Lane, #04-02, Singapore 049123",
  fye: "06-30",
  data: {
    shortName: "Zarvo Pay",
    people: [
      { name: "Chris Lane", role: "Director" },
      { name: "Jamie Ng", role: "Director" },
      { name: "Alex Koh", role: "Secretary" },
    ],
    shareholders: [
      { name: "Northwind Ventures Pte. Ltd.", shares: 300 },
      { name: "Chris Lane", shares: 700 },
    ],
  },
};
const today = "2026-12-22";
const template = readFileSync(path.join(process.cwd(), "private/cosec-templates/agm-papers.docx"));
const parts = (buf: Buffer) => {
  const z = new PizZip(buf);
  return Object.fromEntries(Object.keys(z.files).filter((n) => !z.files[n].dir).map((n) => [n, z.file(n)!.asText()]));
};
/** The XML with every word taken out: what is left is the formatting and the layout. */
const shape = (xml: string) => xml.replace(/<w:t(?: [^>]*)?>[^<]*<\/w:t>/g, "<w:t/>").replace(/<w:t(?: [^>]*)?\/>/g, "<w:t/>");
const text = (xml: string) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");

test("precedents: every precedent's template is in private/, never a public file", () => {
  for (const p of PRECEDENTS) assert.ok(readFileSync(path.join(process.cwd(), "private/cosec-templates", p.file)).length > 1000, p.file);
});

test("precedents: only the words change – every other part of the Word file is the template's, byte for byte", async () => {
  const out = await fillPrecedent(co, "agm-papers", { fyEnd: "2026-06-30", audit: "audited", auditor: "Harlow Pine LLP", chair: "Chris Lane" }, today, template);
  assert.ok(out);
  const a = parts(template);
  const b = parts(out!.file);
  assert.deepEqual(Object.keys(b).sort(), Object.keys(a).sort(), "same parts");
  for (const n of Object.keys(a)) {
    if (n === "word/document.xml" || /^word\/header\d*\.xml$/.test(n)) continue;
    assert.equal(b[n], a[n], `${n} is unchanged`);
  }
  /* the header: same formatting, new words */
  for (const n of Object.keys(a).filter((x) => /^word\/header\d*\.xml$/.test(x))) assert.equal(shape(b[n]), shape(a[n]), `${n} keeps its formatting`);
  /* the body: with 2 directors and 2 shareholders each signature table keeps its one row, so the layout is the
     template's exactly, less the three lines that only hold {#audited} / {/audited} */
  const tagOnly = /<w:p>(?:(?!<w:p>).)*?<w:t(?: [^>]*)?>\{[#/]audited\}<\/w:t>(?:(?!<w:p>).)*?<\/w:p>/g;
  assert.equal(shape(b["word/document.xml"]), shape(a["word/document.xml"].replace(tagOnly, "")));
});

test("precedents: every tag is filled; the words follow what is typed", async () => {
  const out = await fillPrecedent(co, "agm-papers", { fyEnd: "2026-06-30", audit: "audited", auditor: "Harlow Pine LLP", chair: "Chris Lane", agmDate: "2026-12-30", time: "10am" }, today, template);
  const p = parts(out!.file);
  const all = Object.entries(p)
    .filter(([n]) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n))
    .map(([, x]) => text(x))
    .join("\n");
  assert.doesNotMatch(all, /[{}]/, "no tag left");
  for (const s of ["ZARVO PAY PTE. LTD.", "UEN: 202400001A", "21 MARLOW LANE #04-02 SINGAPORE 049123", "30 JUNE 2026", "HARLOW PINE LLP", "CHRIS LANE", "JAMIE NG", "NORTHWIND VENTURES PTE. LTD.", "Corporate Shareholder / Representative", "3. Re-appointment of Auditor", "4. Annual General Meeting", "6. Any Other Business", "Date: 30 December 2026", "10am"]) assert.ok(all.includes(s), s);
  assert.equal(out!.name, "Zarvo Pay - AGM papers FY2026.docx");
});

test("precedents: unaudited accounts leave out the auditor and number the rest on", async () => {
  const out = await fillPrecedent(co, "agm-papers", { fyEnd: "2026-06-30", audit: "unaudited" }, today, template);
  const all = text(parts(out!.file)["word/document.xml"]);
  assert.doesNotMatch(all, /Auditor/);
  assert.match(all, /Unaudited Financial Statements/);
  assert.match(all, /3\. Annual General Meeting/);
  assert.match(all, /4\. Re-Election of Board of Directors/);
  assert.match(all, /5\. Any Other Business/);
});

test("precedents: the signers: companies left, people right; the company signs first for its treasury shares when chosen, as in the precedent", () => {
  const withTreasury: CosecCompany = { ...co, data: { ...co.data, shares: { issued: 1000, treasury: 50 }, shareholders: [...co.data.shareholders!, { name: "Jamie Ng", shares: 10 }] } };
  assert.deepEqual(holderPairs(withTreasury), [
    ["Northwind Ventures Pte. Ltd.", "Chris Lane"],
    [null, "Jamie Ng"],
  ]);
  assert.deepEqual(holderPairs(withTreasury, true), [
    ["Zarvo Pay Pte. Ltd.", "Chris Lane"],
    ["Northwind Ventures Pte. Ltd.", "Jamie Ng"],
  ]);
  assert.equal(PRECEDENTS[0].defaults(withTreasury, today).treasury, "yes");
  assert.equal(PRECEDENTS[0].defaults(co, today).treasury, "no");
  assert.equal(precedentAddress("7 Example Road, #12-07, Example Tower, Singapore 000001"), "7 EXAMPLE ROAD #12-07 EXAMPLE TOWER SINGAPORE 000001");
});

test("precedents: the precedent's own wording is kept word for word", async () => {
  const out = await fillPrecedent(co, "agm-papers", { fyEnd: "2026-06-30", audit: "audited", auditor: "Harlow Pine LLP" }, today, template);
  const all = text(parts(out!.file)["word/document.xml"]);
  for (const s of ["the number of its member is not more than 50", "unappropriated profits ofthe Company", "the re-appointment the Company’s Auditors", "unappropriated profitsof the Company", "be reappointment as the Company’s Auditors"]) assert.ok(all.includes(s), s);
});

test("uploads: the file's fingerprint is worked out and kept with the document; a bad one is dropped", async () => {
  assert.equal(await sha256Hex(new TextEncoder().encode("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const good = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  const c2 = addDocuments(co, [
    { title: "Signed minutes.pdf", folder: "AGM", path: "zarvo/11111111-2222-3333-4444-555555555555/1-Signed minutes.pdf", sha256: good },
    { title: "Other.pdf", folder: "AGM", path: "zarvo/11111111-2222-3333-4444-555555555555/2-Other.pdf", sha256: "not-a-hash" },
  ]);
  assert.equal(c2.data.documents![0].sha256, good);
  assert.equal(c2.data.documents![1].sha256, undefined);
});
