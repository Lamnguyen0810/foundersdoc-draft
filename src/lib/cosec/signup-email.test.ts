import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCosec, cosecEmail, isUen, mailtoHref, STAGES } from "./signup-email";

const base = { name: "Alex Tan", role: "Director", email: "alex@acme.example", company: "Acme Pte. Ltd.", needs: ["Move from our current company secretary", "Not real"] };

test("0421: FD Cosec email for an incorporated company: to administrator@, cc fd.documents@, with the UEN", () => {
  const a = { ...base, stage: STAGES[0], uen: "202512345k", fyeMonth: "June" };
  assert.deepEqual(checkCosec(a), []);
  const e = cosecEmail(a);
  assert.equal(e.to, "administrator@foundersdoc.com");
  assert.equal(e.cc, "fd.documents@foundersdoc.com");
  assert.equal(e.subject, "FD Cosec: request from Acme Pte. Ltd.");
  assert.match(e.body, /UEN: 202512345K/);
  assert.match(e.body, /Financial year end: end of June/);
  assert.match(e.body, /We would like help with: move from our current company secretary\.$/m);
  assert.doesNotMatch(e.body, /Not real/);
  assert.ok(mailtoHref(e).startsWith("mailto:administrator@foundersdoc.com?cc=fd.documents%40foundersdoc.com"));
});

test("0421: FD Cosec email for a company still to be incorporated: no UEN asked", () => {
  const a = { ...base, stage: STAGES[1], company: "Acme Robotics", uen: "" };
  assert.deepEqual(checkCosec(a), []);
  const e = cosecEmail(a);
  assert.equal(e.subject, "FD Cosec: incorporation request for Acme Robotics");
  assert.match(e.body, /Proposed company name: Acme Robotics/);
  assert.doesNotMatch(e.body, /UEN:/);
});

test("0421: missing answers are listed", () => {
  assert.deepEqual(checkCosec({ name: "", email: "x", company: "", needs: [] }), ["Add your name.", "Add a valid email address.", "Choose whether your company is incorporated yet."]);
  assert.deepEqual(checkCosec({ ...base, stage: STAGES[0], uen: "123" }), ["Add your company's UEN (e.g. 202512345K)."]);
  assert.ok(isUen("53012345A") && !isUen("ABC"));
});
