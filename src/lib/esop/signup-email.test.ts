import { test } from "node:test";
import assert from "node:assert/strict";
import { checkSignup, mailtoHref, signupEmail, SIGNUP_CC, SIGNUP_TO } from "./signup-email";

const a = { name: "Jane Doe", role: "CFO", email: "jane@acme.example", company: "Acme Pte. Ltd.", uen: "202500000X", country: "Singapore", stage: "We do not have an ESOP yet", holders: "1 to 10", help: ["Set up the dashboard for us", "Not a real option"], notes: "Call me" };

test("0418: the sign-up email goes to administrator@ with fd.documents@ in cc, from the answers", () => {
  assert.deepEqual(checkSignup(a), []);
  const e = signupEmail(a);
  assert.equal(e.to, SIGNUP_TO);
  assert.equal(e.cc, SIGNUP_CC);
  assert.equal(e.to, "administrator@foundersdoc.com");
  assert.equal(e.cc, "fd.documents@foundersdoc.com");
  assert.match(e.subject, /Acme Pte\. Ltd\./);
  assert.match(e.body, /Contact: Jane Doe, CFO/);
  assert.match(e.body, /We would like help to: set up the dashboard for us\.$/m);
  assert.doesNotMatch(e.body, /Not a real option/);
  assert.doesNotMatch(e.body, /Phone:/, "an empty answer leaves its line out");
  const href = mailtoHref(e);
  assert.ok(href.startsWith("mailto:administrator@foundersdoc.com?cc=fd.documents%40foundersdoc.com&subject="));
});

test("0418: missing answers are listed", () => {
  assert.deepEqual(checkSignup({ name: "", email: "x", company: "", help: [] }), ["Add your name.", "Add a valid email address.", "Add your company's name.", "Choose where your ESOP is at."]);
});
