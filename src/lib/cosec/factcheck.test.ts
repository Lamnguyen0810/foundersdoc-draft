import { test } from "node:test";
import assert from "node:assert/strict";
import { fcDocHref, fcFileName, fcInScope, fcProgress, isFcPick, type FcQuestion } from "./factcheck-core";

const q = (id: string, kind: FcQuestion["kind"], info = false): FcQuestion => ({ id, client: "Acme", company: null, slug: "acme", kind, num: null, area: "", due: null, found: "", ask: "", docs: [], info });

test("fact-check: progress counts only what needs an answer", () => {
  const qs = [q("a1", "q"), q("a2", "f"), q("a3", "q", true), q("a4", "a")];
  assert.deepEqual(fcProgress(qs, {}), { total: 2, done: 0, pct: 0 });
  assert.deepEqual(fcProgress(qs, { a1: {}, a3: {}, a4: {} }), { total: 2, done: 1, pct: 50 });
  assert.deepEqual(fcProgress([], {}), { total: 0, done: 0, pct: 0 });
});

test("fact-check: related documents link to the client's dashboard", () => {
  assert.equal(fcDocHref("acme", "Invoice INV-1213"), "/cosec/acme/documents?q=INV-1213");
  assert.equal(fcDocHref("acme", "Bizfile as at 13 Jan 2026"), "/cosec/acme/documents?q=Bizfile");
  assert.equal(fcDocHref("acme", "Email of 22 Sep 2026"), "/cosec/acme/emails");
  assert.equal(fcDocHref("acme", "Passport"), "/cosec/acme/kyc");
  assert.equal(fcDocHref("acme", "KYC: Certificate of Incumbency"), "/cosec/acme/kyc");
  assert.equal(fcDocHref("acme", "Resolutions"), "/cosec/acme/documents?q=Resolutions");
  assert.equal(fcDocHref(null, "Resolutions"), null);
  assert.equal(fcDocHref("../x", "Resolutions"), null);
});

test("fact-check: picks and file names", () => {
  assert.ok(isFcPick("Not required") && !isFcPick("Maybe"));
  assert.equal(fcFileName("C:\\x\\S1234567D receipt.pdf"), "receipt.pdf");
  assert.equal(fcFileName("<>"), "File");
});

test("fact-check (0439): a link for one client sees only that client's questions", () => {
  assert.equal(fcInScope("Antikythera", "Antikythera"), true);
  assert.equal(fcInScope("Tapmad", "Antikythera"), false);
  assert.equal(fcInScope("Tapmad", null), true);
  assert.equal(fcInScope("Tapmad", undefined), true);
  assert.equal(fcInScope("Tapmad", ""), true);
});
