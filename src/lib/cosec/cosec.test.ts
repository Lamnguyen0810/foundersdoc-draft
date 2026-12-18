import { test } from "node:test";
import assert from "node:assert/strict";
import { deadlinesFor, forViewer, fyes, invoiceStatus, nextDeadline, yearTimeline } from "./deadlines";
import { DEMO_COSEC, DEMO_OTHERS } from "./demo";
import { addDocument, addInvoice, addNote, addPerson, addRequest, advanceRequest, cancelRequest, ceasePerson, markFilingDone, markInvoicePaid, markNotRequired, removeRegisterEntry, reopenFiling, removeDocument, saveController, saveNomineeDirector, saveNomineeShareholder, setArchived, setExtension, setRules, setToConfirm, setWaitingOn, actorOf, signNew, updateDetails, updateShareholder } from "./edit";
import { nextStepLabel, openRequests, requestAge } from "./requests";
import { registerTables, registersHtml, registersOf } from "./registers";
import { searchFile } from "./search";
import { ASSISTANT_SYSTEM, assistantUser, builtInAnswer, fileFacts } from "./assistant";
import { officerChecks } from "./checks";
import { deadlinesIcs } from "./ics";
import { glance, portfolio } from "./portfolio";
import { billing, currentYear, filingProgress, ownership } from "./charts";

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
  assert.equal(invoiceStatus({ due: "2026-10-08", paidUndated: true }, "2026-12-10"), "paid", "0415: paid with the date not on file");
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

/* ── 0368: the team's edits, quick checks, calendar file, all clients ── */


const open = { ...DEMO_COSEC, data: { ...DEMO_COSEC.data, filings: [] } };

test("mark a filing done, not required, to confirm, reopen", () => {
  let c = markFilingDone(open, "2026-06-30", "agm", "2026-09-23", "Held");
  let d = deadlinesFor(c, "2026-12-10").find((x) => x.fye === "2026-06-30" && x.kind === "agm");
  assert.equal(d?.status, "done");
  assert.equal(c.data.history?.at(-1)?.text, "AGM – FY2026 done");
  c = markNotRequired(c, "2026-06-30", "eci", "2026-10-01");
  d = deadlinesFor(c, "2026-12-10").find((x) => x.fye === "2026-06-30" && x.kind === "eci");
  assert.equal(d?.status, "done");
  assert.equal(d?.notRequired, true);
  c = setToConfirm(c, "2026-06-30", "tax", true, "Ask the accountant");
  assert.equal(deadlinesFor(c, "2026-12-10").find((x) => x.fye === "2026-06-30" && x.kind === "tax")?.status, "check");
  c = reopenFiling(c, "2026-06-30", "agm");
  assert.notEqual(deadlinesFor(c, "2026-12-10").find((x) => x.fye === "2026-06-30" && x.kind === "agm")?.status, "done");
  assert.throws(() => markFilingDone(open, "2026-06-30", "agm", ""), /date/);
});

test("documents and invoices: checked, history kept, duplicates refused", () => {
  const c = addDocument(open, { title: "  AGM 2027  ", folder: "", date: "2027-12-01" });
  assert.equal(c.data.documents?.at(-1)?.title, "AGM 2027");
  assert.equal(c.data.documents?.at(-1)?.folder, "Other");
  assert.throws(() => addDocument(open, { title: "X", folder: "AGM", href: "http://x" }), /https/);
  assert.equal(removeDocument(c, (c.data.documents?.length ?? 1) - 1).data.documents?.length, open.data.documents?.length);
  assert.throws(() => addInvoice(open, { number: "inv-0001", description: "", amount: 10, issued: "2026-12-01", due: "2026-12-08" }), /already/);
  assert.throws(() => addInvoice(open, { number: "INV-9", description: "", amount: 10, issued: "2026-12-08", due: "2026-12-01" }), /before/);
  const paid = markInvoicePaid(open, 0, "2026-12-10");
  assert.equal(invoiceStatus(paid.data.invoices![0], "2026-12-10"), "paid");
  assert.match(paid.data.history!.at(-1)!.text, /paid/);
});

test("officers: added, ceased (kept as former), quick checks", () => {
  let c = addPerson(open, { name: "New Director", role: "Director", appointed: "2026-12-01", resident: true });
  assert.equal(officerChecks(c).find((k) => /resident/.test(k.label))?.ok, true);
  assert.equal(officerChecks(open).find((k) => /resident/.test(k.label))?.ok, null, "not recorded: to confirm");
  const sec = c.data.people!.findIndex((p) => p.role === "Secretary");
  c = ceasePerson(c, sec, "2026-12-05");
  assert.equal(c.data.people![sec].ceased, "2026-12-05");
  assert.equal(officerChecks(c).find((k) => /secretary appointed/.test(k.label))?.ok, false);
  const sole = { ...open, data: { ...open.data, people: [{ name: "A B", role: "Director" }, { name: "A B", role: "Secretary" }] } };
  assert.equal(officerChecks(sole).find((k) => /Sole director/.test(k.label))?.ok, false);
  assert.throws(() => ceasePerson(open, 0, "2020-01-01"), /before/);
});

test("shares must add up to the issued shares", () => {
  assert.equal(officerChecks(open).find((k) => /add up/.test(k.label))?.ok, true);
  const c = updateShareholder(open, 0, { name: "Sample Director One", shares: 1_500_000 });
  assert.equal(officerChecks(c).find((k) => /add up/.test(k.label))?.ok, false);
});

test("details: FYE change logged, UEN checked; archive", () => {
  const d = { name: open.name, uen: open.uen, fye: "12-31", incorporated: open.incorporated, companyType: open.companyType, registeredOffice: open.registeredOffice, status: open.status, tag: open.tag };
  const c = updateDetails(open, d);
  assert.equal(c.fye, "12-31");
  assert.match(c.data.history!.at(-1)!.text, /financial year end/);
  assert.throws(() => updateDetails(open, { ...d, uen: "12" }), /UEN/);
  assert.equal(setArchived(open, true).status, "Archived");
});

test("calendar file: open deadlines only, CRLF, lines folded at 75 octets", () => {
  const ics = deadlinesIcs("Test", deadlinesFor(open, "2026-12-10").map((deadline) => ({ company: open, deadline })), "2026-12-10T08:00:00.000Z");
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270131"), "FY2026 annual return");
  assert.ok(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75));
  const done = deadlinesIcs("Test", deadlinesFor(DEMO_COSEC, "2026-12-10").map((deadline) => ({ company: DEMO_COSEC, deadline })), "2026-12-10T08:00:00Z");
  assert.ok(!done.includes("20261231"), "FY2026 AGM done: not in the calendar");
});

test("all clients: totals and the coming-up list", () => {
  const p = portfolio([DEMO_COSEC, { ...open, slug: "b", name: "B" }], "2027-02-05");
  assert.equal(p.totals.clients, 2);
  assert.ok(p.totals.overdue >= 2, "B's FY2026 AGM and AR are overdue");
  assert.equal(p.rows[0].company.slug, "b", "the client with the earliest open deadline first");
  assert.ok(p.upcoming.every((u, k, a) => !k || a[k - 1].deadline.due <= u.deadline.due));
});

/* ── 0370: whose move it is, requests, registers, the year at a glance ── */

test("waiting on: Founders Doc by default, the client when set; cleared once done", () => {
  let c = setWaitingOn(open, "2026-06-30", "agm", "client", "Signed accounts needed");
  let d = deadlinesFor(c, "2026-12-10").find((x) => x.fye === "2026-06-30" && x.kind === "agm")!;
  assert.equal(d.waitingOn, "client");
  assert.equal(d.note, "Signed accounts needed");
  assert.equal(deadlinesFor(c, "2026-12-10").find((x) => x.kind === "ar")!.waitingOn, "fd");
  c = markFilingDone(c, "2026-06-30", "agm", "2026-12-01", "", "T260012345");
  d = deadlinesFor(c, "2026-12-10").find((x) => x.fye === "2026-06-30" && x.kind === "agm")!;
  assert.equal(d.status, "done");
  assert.equal(d.ref, "T260012345");
  assert.throws(() => setWaitingOn(c, "2026-06-30", "agm", "client"), /already done/);
});

test("requests: numbered, moved step by step, with the client while signing, then completed", () => {
  const bare = { ...open, data: { ...open.data, requests: [] } };
  let c = addRequest(bare, { kind: "Appoint a director", fee: 100, opened: "2026-12-01" });
  c = addRequest(c, { kind: "Share transfer", title: "Transfer 100 shares", opened: "2026-12-02" });
  assert.deepEqual(c.data.requests!.map((r) => r.id), ["R-0001", "R-0002"]);
  assert.equal(c.data.requests![0].title, "Appoint a director");
  assert.equal(openRequests(c).length, 2);
  c = advanceRequest(c, "R-0001", "2026-12-03");
  c = advanceRequest(c, "R-0001", "2026-12-04");
  assert.equal(c.data.requests![0].status, "signing");
  assert.equal(c.data.requests![0].waitingOn, "client");
  assert.equal(nextStepLabel(c.data.requests![0]), "Completed");
  c = advanceRequest(c, "R-0001", "2026-12-08", "T26000001");
  assert.equal(c.data.requests![0].status, "filed");
  assert.equal(c.data.requests![0].closed, "2026-12-08");
  assert.throws(() => advanceRequest(c, "R-0001", "2026-12-09"), /already closed/);
  c = cancelRequest(c, "R-0002", "2026-12-09");
  assert.equal(openRequests(c).length, 0);
  assert.match(c.data.history!.at(-1)!.text, /R-0002 cancelled/);
  assert.throws(() => addRequest(bare, { kind: "Other", fee: -1, opened: "2026-12-01" }), /fee/);
});

test("registers: officers and members from the file; controllers and nominees kept on their own; never an ID", () => {
  let c = saveController(open, null, { name: "Sample Holdings Ltd", kind: "Corporate", nature: "Holds more than 25% of the shares", since: "2025-11-13" });
  c = saveNomineeDirector(c, null, { director: "Sample Director Two", nominator: "Sample Holdings Ltd", since: "2025-11-13" });
  const r = Object.fromEntries(registersOf(c).map((x) => [x.key, x]));
  assert.equal(r.directors.rows.length, 2);
  assert.equal(r.secretaries.rows.length, 1);
  assert.deepEqual(r.members.rows[0], ["Sample Director One", "Ordinary", 1_200_000, 60]);
  assert.equal(r.controllers.rows.at(-1)![5], "Not yet confirmed");
  assert.equal(r.nomineeDirectors.rows[0][4], "Current");
  assert.equal(r.nomineeShareholders.rows.length, 0);
  assert.throws(() => saveNomineeShareholder(c, null, { shareholder: "A", nominator: "" }), /nominator/);
  assert.throws(() => saveController(c, null, { name: "X", kind: "Individual", since: "2026-01-02", ceased: "2026-01-01" }), /before/);
  const html = registersHtml(c, "10 Dec 2026");
  assert.match(html, /Register of registrable controllers <small>\(s 386AF Companies Act\)<\/small>/);
  assert.match(html, /Register of nominee shareholders[^<]*<small>[^<]*<\/small><\/h2><p class="none">Nil\.<\/p>/);
  assert.doesNotMatch(html, /NRIC|passport/i);
  assert.equal(Object.keys(registerTables(c)).length, 6);
  assert.equal(removeRegisterEntry(c, "nomineeDirectors", 0).data.nomineeDirectors!.length, 0);
});

test("the year at a glance: the year with the next open filing, year end first, in date order", () => {
  const t = yearTimeline(deadlinesFor(DEMO_COSEC, "2026-12-10"), "2026-12-10")!;
  assert.equal(t.fye, "2027-06-30");
  assert.deepEqual(t.steps.map((s) => s.key), ["fye", "eci", "agm", "ar", "tax"]);
  assert.equal(t.steps[1].deadline?.waitingOn, "client");
  const late = yearTimeline(deadlinesFor(open, "2027-02-05"), "2027-02-05")!;
  assert.equal(late.fye, "2026-06-30");
  assert.equal(late.steps[0].state, "past");
  assert.equal(late.steps.find((s) => s.key === "ar")?.state, "overdue");
});

test("all clients: open requests and what is waiting on clients are counted", () => {
  const p = portfolio([DEMO_COSEC], "2026-12-10");
  assert.equal(p.totals.openRequests, 2);
  assert.equal(p.totals.withClient, 2, "the FY2027 ECI and R-0002");
});

/* ── 0371: search on a file, the assistant ── */

test("search: every word must match; pages, people, documents, requests, other clients", () => {
  const others = [{ slug: "demo", name: DEMO_COSEC.name }, { slug: "acme", name: "Acme Holdings Pte. Ltd.", uen: "201912345A" }];
  const hit = (q: string, team = true) => searchFile(DEMO_COSEC, q, "2026-12-10", { team, others });
  assert.deepEqual(hit("director two").map((h) => `${h.group}:${h.label}`), ["People:Sample Director Two", "People:Sample Director Two", "Requests:R-0001 · Update Sample Director Two's residential address"]);
  assert.ok(hit("tax").some((h) => h.group === "Documents" && /Tax computation/.test(h.label)));
  assert.ok(hit("agm").some((h) => h.group === "Filings"));
  assert.deepEqual(hit("acme").map((h) => h.href), ["/cosec/acme"]);
  assert.equal(hit("201912345a").length, 1, "by UEN");
  assert.ok(hit("settings").some((h) => h.group === "Pages"));
  assert.ok(!hit("settings", false).some((h) => h.label === "Settings"), "no Settings page for a client");
  assert.deepEqual(hit("   "), []);
  assert.deepEqual(hit("zzzz"), []);
});

test("assistant (built in): answers from the file, with a link to the page", () => {
  const ask = (q: string) => builtInAnswer(q, DEMO_COSEC, "2026-12-10");
  assert.match(ask("What is due next?").text, /^Next: Estimated chargeable income \(ECI\) – FY2027, due 30 Sep 2027 \(in 294 days\), waiting on the client\./);
  assert.match(ask("when is the AGM").text, /AGM – FY2027: due 31 Dec 2027[^\n]*with Founders Doc\nLast one: AGM – FY2026, done 23 Sep 2026\./);
  assert.match(ask("Who are the directors?").text, /Sample Director One – Director, since 13 Nov 2025\n• Sample Director Two/);
  assert.doesNotMatch(ask("Who are the directors?").text, /Secretary/);
  assert.match(ask("Any unpaid invoices?").text, /INV-0001 – S\$980\.00, due 8 Oct 2026 \(overdue\)/);
  assert.match(ask("What is waiting on the client?").text, /ECI\) – FY2027[^\n]*Management accounts[^\n]*\n• R-0002 Appoint Sample Director Three/);
  assert.match(ask("who owns the shares").text, /2,000,000 ordinary shares issued[\s\S]*Registrable controller: Sample Director One/);
  assert.equal(ask("What is due next?").links?.[0].href, "/cosec/demo/deadlines");
  assert.equal(ask("What is due next?").source, "file");
  assert.match(ask("what's the weather").text, /I can answer from this file/);
});

test("assistant (AI on): the prompt holds the file's facts and the question, and tells the model to stay on the file", () => {
  const u = assistantUser(DEMO_COSEC, "2026-12-10", "  when is\nthe AGM?  ");
  assert.match(u, /^<file>\nToday: 2026-12-10\nCompany: Sample ESOP Holdings Pte\. Ltd\., UEN 202500000X/);
  assert.match(u, /- AGM – FY2027: due 2027-12-31; status later; with Founders Doc/);
  assert.match(u, /<\/file>\n\nQuestion: when is the AGM\?$/);
  assert.match(ASSISTANT_SYSTEM, /only from the FILE/);
  assert.match(ASSISTANT_SYSTEM, /not give legal or tax advice/);
  assert.ok(fileFacts(DEMO_COSEC, "2026-12-10").length < 12_001);
});

/* ── 0372: a request gone quiet, the figures behind the charts ── */

test("request age: days open, days since the last update, flagged after a week of quiet", () => {
  const r = { id: "R-0001", kind: "Other", title: "x", status: "in_progress" as const, waitingOn: "fd" as const, opened: "2026-12-01" };
  assert.deepEqual(requestAge(r, "2026-12-10"), { open: 9, quiet: 9, stale: true });
  assert.deepEqual(requestAge({ ...r, updated: "2026-12-08" }, "2026-12-10"), { open: 9, quiet: 2, stale: false });
  assert.deepEqual(requestAge({ ...r, status: "filed", closed: "2026-12-05" }, "2026-12-10"), { open: 4, quiet: 0, stale: false });
  const moved = advanceRequest({ ...open, data: { ...open.data, requests: [{ ...r, status: "received" }] } }, "R-0001", "2026-12-09");
  assert.equal(moved.data.requests![0].updated, "2026-12-09");
});

test("charts: filings by month due (late ones in front), requests by step, invoices this year", () => {
  const all = [DEMO_COSEC, ...DEMO_OTHERS];
  const g = glance(all, "2026-12-10");
  assert.equal(g.months.length, 12);
  assert.deepEqual([g.months[0].key, g.months[11].key], ["2026-12", "2027-11"]);
  assert.deepEqual(g.late, { fd: 1, client: 0 }, "Sample Trading's YA2026 Form C-S, due 30 Nov 2026");
  const of = (key: string) => g.months.find((m) => m.key === key)!;
  assert.deepEqual([of("2027-09").fd, of("2027-09").client], [1, 1], "Sample Labs' AGM (FD) and the demo's ECI (client)");
  assert.deepEqual([of("2027-06").fd, of("2027-06").client], [1, 1], "Sample Labs' ECI (FD) and Sample Trading's AGM (client)");
  const drawn = g.months.reduce((n, m) => n + m.fd + m.client, 0) + g.late.fd + g.late.client;
  const within = all.flatMap((c) => deadlinesFor(c, "2026-12-10")).filter((d) => d.status !== "done" && d.status !== "check" && d.due < "2027-12-01").length;
  assert.equal(drawn, within, "every open filing due before Dec 2027 is in exactly one column");
  assert.deepEqual(g.steps.map((s) => s.n), [1, 2, 1]);
  assert.equal(g.quietRequests, 2, "the demo's R-0002 and Sample Trading's R-0001");
  assert.deepEqual(g.invoices, { paidYear: 1960, due: 150, overdue: 980, year: "2026" });
});

/* ── 0373: filing rules, extensions of time, who made a change, a client's charts ── */

test("filing rules: no AGM (s 175A) and no ECI show Not required every year, never overdue", () => {
  const c = setRules(open, { noAgm: true, noEci: true });
  const d = deadlinesFor(c, "2027-02-05");
  assert.ok(d.filter((x) => x.kind === "agm" || x.kind === "eci").every((x) => x.status === "done" && x.notRequired && x.byRule));
  assert.equal(d.find((x) => x.kind === "ar" && x.fye === "2026-06-30")?.status, "overdue", "the annual return always stays");
  assert.match(c.data.history!.at(-1)!.text, /AGM not held \(s 175A\); ECI not filed/);
  const held = markFilingDone(c, "2026-06-30", "agm", "2026-12-01");
  assert.equal(deadlinesFor(held, "2027-02-05").find((x) => x.kind === "agm" && x.fye === "2026-06-30")?.byRule, undefined, "an AGM actually held still shows as done");
  assert.equal(setRules(c, {}).data.rules, undefined);
  assert.equal(setRules(open, {}).data.history?.length, open.data.history?.length, "no change, no history line");
});

test("extension of time: moves the due date later, never earlier, and can be removed", () => {
  let c = setExtension(open, "2026-06-30", "ar", "2027-03-31", "EOT approved");
  let ar = deadlinesFor(c, "2027-02-05").find((x) => x.kind === "ar" && x.fye === "2026-06-30")!;
  assert.deepEqual([ar.due, ar.wasDue, ar.status], ["2027-03-31", "2027-01-31", "later"]);
  assert.match(ar.rule, /extended$/);
  c = setExtension(c, "2026-06-30", "ar", "2026-12-01");
  ar = deadlinesFor(c, "2027-02-05").find((x) => x.kind === "ar" && x.fye === "2026-06-30")!;
  assert.deepEqual([ar.due, ar.wasDue], ["2027-01-31", undefined], "an earlier date is ignored");
  c = setExtension(c, "2026-06-30", "ar", "");
  assert.equal(c.data.filings!.find((f) => f.kind === "ar")?.extendedTo, undefined);
  assert.throws(() => setExtension(markFilingDone(open, "2026-06-30", "ar", "2027-01-10"), "2026-06-30", "ar", "2027-03-31"), /already done/);
});

test("who made a change: initials only, on the new history lines only", () => {
  assert.equal(actorOf("hong.lam@foundersdoc.com"), "HL");
  assert.equal(actorOf("administrator@foundersdoc.com"), "AD");
  assert.equal(actorOf(null), "FD");
  const after = signNew(open, addNote(open, "Reminder sent", "2026-12-10"), "HL");
  assert.equal(after.data.history!.at(-1)!.by, "HL");
  assert.ok(after.data.history!.slice(0, -1).every((e) => e.by === undefined), "older lines are left alone");
  assert.doesNotMatch(JSON.stringify(after.data.history), /@|hong|lam/i, "never a name or an email");
});

test("a client's charts: filings per year, ownership (top holders, then Others), billing", () => {
  const years = filingProgress(deadlinesFor(DEMO_COSEC, "2026-12-10"));
  assert.deepEqual(years.map((y) => [y.label, y.done, y.total]), [["FY2026", 4, 4], ["FY2027", 0, 4]]);
  assert.equal(currentYear(years)?.label, "FY2027");
  assert.equal(currentYear(years)?.next?.kind, "eci");
  assert.deepEqual(ownership(DEMO_COSEC).map((s) => [s.name, s.pct]), [["Sample Director One", 60], ["Sample Director Two", 25], ["Sample Investor Ltd", 15]]);
  const many = { ...DEMO_COSEC, data: { ...DEMO_COSEC.data, shares: { issued: 700 }, shareholders: [100, 100, 100, 100, 100, 100, 100].map((shares, i) => ({ name: `H${i}`, shares })) } };
  const o = ownership(many);
  assert.equal(o.length, 6);
  assert.deepEqual([o[5].name, o[5].shares, o[5].other], ["Others (2)", 200, true]);
  assert.deepEqual(ownership({ ...DEMO_COSEC, data: {} }), []);
  assert.deepEqual(billing(DEMO_COSEC, "2026-12-10"), { year: "2026", paidYear: 0, due: 0, overdue: 980, open: 1 });
});

/* 0394 (Rachel, 15 Dec 2026): Clouted's client view listed the team's "to confirm" notes as things needing the client's attention. */
test("to confirm: the team sees it; a client never does, in the list, the next deadline, the year shown, the search or the assistant", () => {
  const filings = [
    { fye: "2026-06-30", kind: "agm" as const, done: "2026-09-23" },
    { fye: "2026-06-30", kind: "ar" as const, done: "2026-09-23" },
    { fye: "2026-06-30", kind: "eci" as const, check: true, note: "ECI filed or not required? To confirm" },
    { fye: "2026-06-30", kind: "tax" as const, check: true, note: "Form C-S filed? To confirm" },
  ];
  const c = { ...DEMO_COSEC, data: { ...DEMO_COSEC.data, filings } };
  const today = "2026-12-15";
  const all = deadlinesFor(c, today);
  assert.equal(forViewer(all, true).filter((d) => d.status === "check").length, 2, "the team keeps both");
  const client = forViewer(all, false);
  assert.equal(client.filter((d) => d.status === "check").length, 0);
  assert.ok(client.every((d) => d.status !== "overdue"), "nothing overdue for the client");
  /* the year shown moves on to FY2027, and its first deadline is the next one: ECI by 30 Sep 2027 */
  const year = currentYear(filingProgress(client));
  assert.equal(year?.label, "FY2027");
  assert.deepEqual([year?.next?.kind, year?.next?.due], ["eci", "2027-09-30"]);
  assert.equal(yearTimeline(client, today)?.fye, "2027-06-30");
  assert.equal(yearTimeline(all, today)?.fye, "2026-06-30", "the team still sees FY2026 open");
  /* search and the assistant */
  assert.equal(searchFile(c, "confirm", today, {}).length, 0);
  assert.ok(searchFile(c, "confirm", today, { team: true }).length > 0);
  for (const q of ["What is due next?", "ECI", "Form C-S tax"]) assert.doesNotMatch(builtInAnswer(q, c, today, true).text, /to confirm/i, q);
  assert.match(builtInAnswer("ECI", c, today, false).text, /to confirm/i);
  assert.doesNotMatch(assistantUser(c, today, "What is due?", true), /To confirm/);
});

/* 0395: a Bizfile with ordinary and preference shares, treasury shares, a currency on two lines, an address-change
   date after the share count, and a name or country that runs onto the class line (sample names only). */
const SAMPLE_BIZFILE_CLASSES = `Business Profile (Company) of SAMPLE MEDIA HOLDINGS PTE. LTD.
(201899999K) Date: 13 Jan 2026
Name of Company : SAMPLE MEDIA HOLDINGS PTE. LTD.
UEN : 201899999K
Incorporation Date : 08 OCT 2018
FYE As At Date of Last AR : 30 JUN 2022
Issued Share Capital
1
Amount Number of Shares Currency Share Type
3,000 1,800,000 UNITED STATES OF ORDINARY
AMERICA DOLLAR
7,150,000 1,910,623 UNITED STATES OF PREFERENCE
AMERICA DOLLAR
1
Number of Shares includes number of Treasury Shares
Paid-Up Capital
Amount Number of Shares Currency Share Type
3,000 1,800,000 UNITED STATES OF ORDINARY
AMERICA DOLLAR
Company has the following Ordinary Shares held as Treasury Shares
Number of Shares Currency
120,000 UNITED STATES OF AMERICA DOLLAR
Officer(s)
JANE SAMPLE S0000001A SINGAPORE CITIZEN DIRECTOR 10 AUG 2023
Shareholder(s)
SAMPLE VENTURES COOPERATIEF T23UF0000A NETHERLANDS 122,745
U.A. (PREFERENCE)
JOHN SAMPLE K0000001 BRITISH 560,000 17 FEB 2022
(ORDINARY)
SAMPLE INVESTMENTS (PSC) T19UF0000B UNITED ARAB 720,000
EMIRATES (PREFERENCE)
SAMPLE VENTURES LIMITED T17UF0000C BRITISH VIRGIN 1,067,878
ISLANDS (PREFERENCE)
MARY SAMPLE K0000002 BRITISH 560,000 08 JAN 2026
(ORDINARY)
PAUL SAMPLE K0000003 BRITISH 560,000 05 MAY 2022
(ORDINARY)
Abbreviation`;

test("Bizfile with two share classes and treasury shares: every class, every holder, nothing mis-read", async () => {
  const { parseBizfile, companyFromBizfile } = await import("./bizfile");
  const { sharesText, heldBase } = await import("./shares");
  const b = parseBizfile(SAMPLE_BIZFILE_CLASSES.split("\n"));
  assert.deepEqual(b.shares, {
    issued: 3710623,
    amount: 7153000,
    currency: "USD",
    classes: [
      { class: "Ordinary", issued: 1800000, amount: 3000, currency: "USD" },
      { class: "Preference", issued: 1910623, amount: 7150000, currency: "USD" },
    ],
    treasury: 120000,
  });
  assert.deepEqual(b.shareholders, [
    { name: "Sample Ventures Cooperatief U.A.", shares: 122745, class: "Preference" },
    { name: "John Sample", shares: 560000, class: "Ordinary" },
    { name: "Sample Investments (PSC)", shares: 720000, class: "Preference" },
    { name: "Sample Ventures Limited", shares: 1067878, class: "Preference" },
    { name: "Mary Sample", shares: 560000, class: "Ordinary" },
    { name: "Paul Sample", shares: 560000, class: "Ordinary" },
  ]);
  assert.doesNotMatch(JSON.stringify(b), /T23UF0000A|K0000001|S0000001A/, "no identification numbers kept");
  const c = companyFromBizfile(b, "06-30");
  assert.equal(sharesText(c.data.shares), "1,800,000 ordinary and 1,910,623 preference shares (120,000 ordinary held as treasury shares)");
  assert.equal(sharesText(c.data.shares, true), "1,800,000 ordinary (US$3,000) and 1,910,623 preference (US$7,150,000) shares (120,000 ordinary held as treasury shares)");
  assert.equal(heldBase(c), 3590623);
  assert.equal(officerChecks(c).find((k) => /add up/.test(k.label))?.ok, true, "held + treasury = issued");
  assert.equal(registersOf(c).find((r) => r.key === "members")?.rows[1][3], 15.6, "John Sample: 560,000 of 3,590,623 held");
  /* the single-class wording is unchanged */
  assert.equal(sharesText({ issued: 2000000, amount: 1, currency: "SGD", class: "Ordinary" }, true), "2,000,000 ordinary (S$1) shares");
});

test("0411 when to bill: the retainer from 30 days before until it is invoiced, then a year on; completed requests with a fee", async () => {
  const { toBill, plusYear } = await import("./billing");
  const { billRetainer, billRequest } = await import("./edit");
  const base = { slug: "acme", name: "Acme Sample Pte. Ltd.", fye: "12-31", data: { retainer: { period: "2026–2027", fee: 980, nextBilling: "2026-12-22" }, invoices: [], requests: [{ id: "R-0001", kind: "Other", title: "Share transfer", status: "filed", waitingOn: "fd", fee: 300, opened: "2026-11-01", closed: "2026-11-20" }] } } as unknown as import("./types").CosecCompany;
  assert.deepEqual(toBill(base, "2026-11-01").map((b) => b.kind), ["request"], "retainer not yet: more than 30 days ahead");
  const soon = toBill(base, "2026-12-17");
  assert.deepEqual(soon.map((b) => [b.kind, b.state, b.amount]), [["request", "now", 300], ["retainer", "soon", 980]]);
  assert.equal(toBill(base, "2026-12-30").find((b) => b.kind === "retainer")?.state, "late");
  const billed = billRetainer(base, { number: "INV-2001", description: "Annual cosec retainer (2026–2027)", amount: 980, currency: "SGD", issued: "2026-12-18", due: "2026-12-25" });
  assert.equal(billed.data.retainer?.nextBilling, "2027-12-22");
  assert.equal(billed.data.retainer?.lastBilled, "2026-12-18");
  assert.ok(!toBill(billed, "2026-12-30").some((b) => b.kind === "retainer"), "billed: off the list");
  const both = billRequest(billed, "R-0001", { number: "INV-2002", description: "Share transfer", amount: 300, currency: "SGD", issued: "2026-12-18", due: "2026-12-25" });
  assert.equal(both.data.requests?.[0].invoice, "INV-2002");
  assert.deepEqual(toBill(both, "2026-12-30"), []);
  assert.equal(plusYear("2028-02-29"), "2029-02-28");
  /* an invoice issued by hand for the renewal also counts */
  const byHand = { ...base, data: { ...base.data, requests: [], invoices: [{ number: "INV-1999", description: "Annual renewal fee", amount: 980, issued: "2026-12-01", due: "2026-12-08" }] } } as typeof base;
  assert.deepEqual(toBill(byHand, "2026-12-17"), []);
});
