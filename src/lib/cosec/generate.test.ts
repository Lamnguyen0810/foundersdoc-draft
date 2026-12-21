import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { DOCS, GOES_WITH, allText, andList, clean, docById, generate, isCorporate, lastFye, longDate } from "./generate";
import { docxBuffer } from "./generate-word";
import type { CosecCompany } from "./types";

/* Made-up company and people only. */
const co: CosecCompany = {
  slug: "zarvo",
  name: "Zarvo Pay Pte. Ltd.",
  uen: "202400001A",
  incorporated: "2024-03-04",
  companyType: "Exempt private company limited by shares",
  registeredOffice: "10 Example Street, #05-01, Singapore 000010",
  fye: "12-31",
  data: {
    shares: { issued: 1000, currency: "SGD", class: "Ordinary" },
    people: [
      { name: "Chris Lane", role: "Director", appointed: "2024-03-04", resident: true },
      { name: "Jamie Ng", role: "Director", appointed: "2024-03-04" },
      { name: "Robin Tay", role: "Director", appointed: "2023-01-01", ceased: "2024-01-01" },
      { name: "Alex Koh", role: "Secretary", appointed: "2024-03-04" },
    ],
    shareholders: [
      { name: "Chris Lane", shares: 700, class: "Ordinary" },
      { name: "Northwind Ventures Pte. Ltd.", shares: 300, class: "Ordinary" },
    ],
  },
};
const today = "2026-12-21";

test("generate: dates and the last financial year end", () => {
  assert.equal(longDate("2026-06-30"), "30 June 2026");
  assert.match(longDate(""), /^_+$/);
  assert.equal(lastFye("12-31", "2026-12-21"), "2025-12-31");
  assert.equal(lastFye("06-30", "2026-12-21"), "2026-06-30");
  assert.equal(lastFye("12-31", "2026-12-31"), "2026-12-31");
});

test("generate: corporate members sign by an authorised person", () => {
  assert.ok(isCorporate("Northwind Ventures Pte. Ltd."));
  assert.ok(isCorporate("Acme Holdings Limited"));
  assert.ok(!isCorporate("Chris Lane"));
});

test("generate: every document builds with its defaults and only current directors sign", () => {
  const ids = new Set<string>();
  for (const d of DOCS) {
    assert.ok(!ids.has(d.id), `duplicate id ${d.id}`);
    ids.add(d.id);
    const doc = generate(co, d.id, {}, today);
    assert.ok(doc, d.id);
    const text = allText(doc!);
    assert.ok(text.includes("Zarvo Pay Pte. Ltd."), d.id);
    assert.ok(!text.includes("Robin Tay"), `${d.id} names a former director`);
    assert.match(doc!.file, /^[A-Za-z0-9 .-]+[A-Za-z0-9]\.docx$/, `${d.id}: ${doc!.file}`);
    for (const x of d.inputs(co)) assert.match(x.key, /^[a-zA-Z]{1,20}$/, `${d.id}.${x.key}`);
  }
  for (const [k, list] of Object.entries(GOES_WITH)) {
    assert.ok(docById(k), k);
    for (const x of list) assert.ok(docById(x), `${k} → ${x}`);
  }
});

test("generate: the AGM papers follow what is typed", () => {
  const v = { fyEnd: "2025-12-31", audit: "audited", auditor: "Example Audit LLP", dividend: "0.10", fees: "yes", agmDate: "2026-06-15", agmTime: "10.00 a.m." };
  const d = allText(generate(co, "agm-directors", v, today)!);
  assert.match(d, /audited financial statements of the Company for the financial year ended 31 December 2025/);
  assert.match(d, /Independent Auditor's Report/);
  assert.match(d, /any two Directors/);
  assert.match(d, /S\$0\.10 per share/);
  assert.match(d, /Example Audit LLP/);
  assert.match(d, /15 June 2026 at 10\.00 a\.m\./);
  const n = allText(generate(co, "agm-notice", v, today)!);
  assert.match(n, /To re-appoint Example Audit LLP/);
  assert.match(n, /Directors' fees/);
  assert.match(n, /By Order of the Board/);
  /* unaudited: no auditor anywhere, no dividend resolution wording beyond "no dividend" */
  const u = allText(generate(co, "agm-minutes", { fyEnd: "2025-12-31", audit: "unaudited" }, today)!);
  assert.doesNotMatch(u, /auditor/i);
  assert.match(u, /unaudited financial statements/);
  const s = allText(generate(co, "agm-shorter-notice", { agmDate: "2026-06-15" }, today)!);
  assert.match(s, /section 177\(3\)\(a\)/);
  assert.match(s, /Northwind Ventures Pte\. Ltd\.\nAuthorised signatory/);
});

test("generate: nothing private is ever filled in", () => {
  /* Even if someone types an ID number into a name box, the documents keep their blank lines for the
     private particulars; and no document asks for an ID, address or date of birth as an input. */
  for (const d of DOCS) for (const x of d.inputs(co)) assert.doesNotMatch(x.label, /nric|passport|fin\b|date of birth|residential address/i, `${d.id}: ${x.label}`);
  const f45 = allText(generate(co, "consent-director", { person: "Chris Lane" }, today)!);
  assert.match(f45, /NRIC \/ FIN \/ Passport no\.\n_{10,}/);
  assert.match(f45, /Date of birth\n_{10,}/);
  assert.match(f45, /Residential address\n_{10,}/);
});

test("generate: the law checks show where they apply", () => {
  const one: CosecCompany = { ...co, data: { ...co.data, people: [{ name: "Chris Lane", role: "Director", resident: true }] } };
  assert.ok(docById("consent-secretary")!.checks!(one, { person: "Chris Lane" }).some((x) => /s 171\(1E\)/.test(x)));
  assert.ok(docById("director-resignation")!.checks!(one, { person: "Chris Lane" }).some((x) => /s 145\(5\)/.test(x)));
  assert.equal(docById("director-resignation")!.checks!(co, { person: "Jamie Ng" }).length, 0);
  const res = generate(co, "director-resignation", { person: "Jamie Ng" }, today)!;
  const signers = res.pages[0].blocks.flatMap((b) => (b.t === "sign" ? b.signers.map((x) => x.name) : []));
  assert.deepEqual(signers, ["Chris Lane"], "the director leaving does not sign");
  assert.ok(docById("transfer-directors")!.checks!(co, { from: "Chris Lane", shares: "800" }).length === 1);
  const name = allText(generate(co, "change-name", { newName: "Zarvo Group Pte. Ltd." }, today)!);
  assert.match(name, /SPECIAL RESOLUTION/);
  assert.match(name, /section 28/);
  const allot = allText(generate(co, "allotment-members", { allottee: "Jamie Ng", shares: "100", price: "1.00" }, today)!);
  assert.match(allot, /section 161/);
  assert.match(allot, /100 ordinary shares in the capital of the Company to Jamie Ng at SGD 1\.00 per share/);
});

test("generate: the English reads right", () => {
  assert.equal(andList(["Chris Lane"]), "Chris Lane");
  assert.equal(andList(["Chris Lane", "Jamie Ng", "Alex Koh"]), "Chris Lane, Jamie Ng and Alex Koh");
  const one = allText(generate(co, "agm-minutes", { reelect: "Jamie Ng" }, today)!);
  assert.match(one, /It was resolved that Jamie Ng, who retires under the Constitution of the Company, be re-elected as a Director of the Company\./);
  const two = allText(generate(co, "agm-notice", { reelect: "Jamie Ng, Chris Lane" }, today)!);
  assert.match(two, /To re-elect Jamie Ng and Chris Lane, who retire under the Constitution of the Company and are eligible for re-election\./);
  const fs = allText(generate(co, "agm-directors", { audit: "audited", auditor: "Harlow Pine LLP" }, today)!);
  assert.match(fs, /Independent Auditor's Report, be and are hereby approved/);
  assert.match(allText(generate(co, "first-directors", {}, today)!), /NOTED THAT Chris Lane and Jamie Ng were named as the first Directors/);
  const allot = allText(generate(co, "allotment-directors", { allottee: "Jamie Ng", shares: "1", price: "1.00" }, today)!);
  assert.match(allot, /RESOLVED THAT 1 ordinary share in the capital of the Company be and is hereby allotted and issued to Jamie Ng/);
  for (const d of DOCS) assert.doesNotMatch(allText(generate(co, d.id, {}, today)!), /himself or herself|Dear Sirs|\.\.|  /, d.id);
});

test("generate: typed values are trimmed, capped and only plain keys kept", () => {
  const v = clean({ person: "  Jamie Ng  ", "bad key": "x", long: "a".repeat(500), ctl: "a\u0007b" });
  assert.deepEqual(Object.keys(v).sort(), ["ctl", "long", "person"]);
  assert.equal(v.person, "Jamie Ng");
  assert.equal(v.long.length, 300);
  assert.equal(v.ctl, "ab");
});

test("generate: the Word file opens and carries the text, one font", async () => {
  for (const id of ["agm-directors", "controller-register", "resignation-letter", "share-certificate"]) {
    const buf = await docxBuffer(generate(co, id, { agmDate: "2026-06-15" }, today)!);
    const zip = await JSZip.loadAsync(buf);
    const xml = await zip.file("word/document.xml")!.async("string");
    assert.ok(xml.includes("Zarvo Pay Pte. Ltd.") || xml.includes("ZARVO PAY PTE. LTD.") || /Zarvo Pay/i.test(xml), id);
    const fonts = new Set([...xml.matchAll(/w:ascii="([^"]+)"/g)].map((m) => m[1]));
    assert.deepEqual([...fonts], ["Arial"], `${id}: ${[...fonts]}`);
    assert.doesNotMatch(xml, /w:before="[1-9]/, `${id}: space before a paragraph`);
  }
});
