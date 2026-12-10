import { test } from "node:test";
import assert from "node:assert/strict";
import { deadlinesFor, fyes, invoiceStatus, nextDeadline } from "./deadlines";
import { DEMO_COSEC } from "./demo";

test("FYEs from incorporation: the first FYE after it, up to the next one ahead", () => {
  assert.deepEqual(fyes({ fye: "06-30", incorporated: "2025-11-13" }, "2026-12-10"), ["2026-06-30", "2027-06-30"]);
});

test("deadlines from a 30 June FYE: ECI 3 months, AGM 6, annual return 7, Form C-S 30 Nov of the YA", () => {
  const d = deadlinesFor(DEMO_COSEC, "2026-12-10");
  const fy27 = Object.fromEntries(d.filter((x) => x.fye === "2027-06-30").map((x) => [x.kind, x.due]));
  assert.deepEqual(fy27, { eci: "2027-09-30", agm: "2027-12-31", ar: "2028-01-31", tax: "2028-11-30" });
  assert.ok(d.filter((x) => x.fye === "2026-06-30").every((x) => x.status === "done"), "FY2026 all filed");
  assert.equal(nextDeadline(d)?.kind, "eci");
});

test("not filed and past due is overdue; within 30 days is soon", () => {
  const c = { ...DEMO_COSEC, data: { ...DEMO_COSEC.data, filings: [] } };
  assert.equal(deadlinesFor(c, "2026-12-10").find((x) => x.kind === "ar" && x.fye === "2026-06-30")?.status, "later", "due 31 Jan 2027");
  assert.equal(deadlinesFor(c, "2027-02-05").find((x) => x.kind === "ar" && x.fye === "2026-06-30")?.status, "overdue");
  assert.equal(deadlinesFor(c, "2027-09-05").find((x) => x.kind === "eci" && x.fye === "2027-06-30")?.status, "soon");
});

test("invoice status", () => {
  assert.equal(invoiceStatus({ due: "2026-10-08" }, "2026-12-10"), "overdue");
  assert.equal(invoiceStatus({ due: "2026-10-08", paid: "2026-10-05" }, "2026-12-10"), "paid");
  assert.equal(invoiceStatus({ due: "2026-12-20" }, "2026-12-10"), "due");
});

test("a filing marked to check shows To confirm, not Overdue, and is not the next deadline", () => {
  const c = { ...DEMO_COSEC, data: { ...DEMO_COSEC.data, filings: [{ fye: "2026-06-30", kind: "eci" as const, check: true, note: "Nil ECI – waiver to confirm" }] } };
  const d = deadlinesFor(c, "2026-12-10");
  const eci = d.find((x) => x.kind === "eci" && x.fye === "2026-06-30");
  assert.equal(eci?.status, "check");
  assert.notEqual(nextDeadline(d)?.kind === "eci" && nextDeadline(d)?.fye === "2026-06-30", true);
});

/* A made-up Business Profile in ACRA's layout (no real company or person). */
const SAMPLE_BIZFILE = `ACCOUNTING AND CORPORATE REGULATORY AUTHORITY
Business Profile (Company) of SAMPLE HOLDINGS PTE. LTD.
(202599999Z) Date: 23 Sep 2026
Name of Company : SAMPLE HOLDINGS PTE. LTD.
Former Name if any :
UEN : 202599999Z
Incorporation Date : 13 NOV 2025
Company Type : EXEMPT PRIVATE COMPANY LIMITED BY SHARES
Status of Company : LIVE COMPANY
Registered Office Address : 1 SAMPLE ROAD, #01-01, SINGAPORE 000001
Date of Address : 13 NOV 2025
Date of Last AGM : 23 SEP 2026
Date of Last AR : 23 SEP 2026
FYE As At Date of Last AR : 30 JUN 2026
Primary Activity : HOLDING COMPANIES OF FIRMS ENGAGED IN NON-FINANCIAL AND INSURANCE
ACTIVITIES (64202)
Secondary Activity :
Issued Share Capital
Amount Number of Shares Currency Share Type
1 2,000,000 SINGAPORE DOLLAR ORDINARY
Officer(s)
Name Identification Nationality/ Position Date of
JANE SAMPLE TAN S0000001A SINGAPORE CITIZEN DIRECTOR 13 NOV 2025
1 SAMPLE STREET, SINGAPORE 000002
AHMAD BIN SAMPLE S0000002B SINGAPORE SECRETARY 13 NOV 2025
CITIZEN
Shareholder(s)
Name Identification Nationality / Number of Address
JANE SAMPLE TAN S0000001A SINGAPORE CITIZEN 1,500,000
(ORDINARY)
SAMPLE PARENT PTE. LTD. 202000000A SINGAPORE 500,000
(ORDINARY)
Abbreviation
AR : Annual Return`;

test("a Business Profile fills in the client: company, FYE, officers, shareholders, shares, last AGM/AR — never IDs", async () => {
  const { parseBizfile, companyFromBizfile } = await import("./bizfile");
  const b = parseBizfile(SAMPLE_BIZFILE.split("\n"));
  assert.equal(b.company.name, "Sample Holdings Pte. Ltd.");
  assert.equal(b.company.slug, "sample-holdings");
  assert.equal(b.company.uen, "202599999Z");
  assert.equal(b.company.incorporated, "2025-11-13");
  assert.equal(b.company.fye, "06-30");
  assert.equal(b.company.registeredOffice, "1 Sample Road, #01-01, Singapore 000001");
  assert.deepEqual(b.shares, { amount: 1, issued: 2000000, currency: "SGD", class: "Ordinary" });
  assert.deepEqual(b.people, [
    { name: "Jane Sample Tan", role: "Director", appointed: "2025-11-13" },
    { name: "Ahmad bin Sample", role: "Secretary", appointed: "2025-11-13" },
  ]);
  assert.deepEqual(b.shareholders, [
    { name: "Jane Sample Tan", shares: 1500000, class: "Ordinary" },
    { name: "Sample Parent Pte. Ltd.", shares: 500000, class: "Ordinary" },
  ]);
  assert.equal(b.lastAgm, "2026-09-23");
  assert.equal(b.fyeOfLastAr, "2026-06-30");
  assert.doesNotMatch(JSON.stringify(b), /S000000\dA|S0000002B/, "no identification numbers kept");
  const c = companyFromBizfile(b, "06-30");
  assert.equal(c.data.filings?.length, 2);
  assert.equal(deadlinesFor(c, "2026-12-10").find((d) => d.kind === "agm" && d.fye === "2026-06-30")?.status, "done");
});

test("saving checks the file: page name, company name, FYE", async () => {
  const { checkCompany } = await import("./validate");
  assert.equal(checkCompany({ ...DEMO_COSEC }).ok, true);
  assert.equal(checkCompany({ ...DEMO_COSEC, slug: "Bad Slug!" }).ok, false);
  assert.equal(checkCompany({ ...DEMO_COSEC, fye: "13-01" }).ok, false);
  assert.equal(checkCompany({ ...DEMO_COSEC, name: " " }).ok, false);
  assert.equal(checkCompany(null).ok, false);
});
