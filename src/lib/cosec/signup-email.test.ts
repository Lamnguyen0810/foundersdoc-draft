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

test("0428: FD Cosec for providers: the email goes to administrator@ with fd.documents@ in cc, from the answers", async () => {
  const { checkProvider, providerEmail, PROVIDER_NEEDS, PROVIDER_SIZES } = await import("./provider-email");
  const a = { name: "Jamie Ng", role: "Director", email: "jamie@example.com", firm: "Harlow Corporate Services", size: PROVIDER_SIZES[1], needs: [PROVIDER_NEEDS[0], PROVIDER_NEEDS[1], "Something made up"], notes: "We look after many dormant companies." };
  assert.deepEqual(checkProvider(a), []);
  const e = providerEmail(a);
  assert.equal(e.to, "administrator@foundersdoc.com");
  assert.equal(e.cc, "fd.documents@foundersdoc.com");
  assert.equal(e.subject, "FD Cosec for providers: request from Harlow Corporate Services");
  assert.match(e.body, /Firm: Harlow Corporate Services/);
  assert.match(e.body, /Companies we look after: 50 to 200 companies/);
  assert.match(e.body, /We would like to: generate our clients' company secretarial papers in our own format; automatic deadline reminders/);
  assert.doesNotMatch(e.body, /Something made up/);
  assert.deepEqual(checkProvider({ name: "", email: "x", firm: "", needs: [] }), ["Add your name.", "Add a valid email address.", "Add your firm's name.", "Choose at least one thing you would like to do."]);
});
