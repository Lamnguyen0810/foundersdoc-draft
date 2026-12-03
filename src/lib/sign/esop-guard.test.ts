import { test } from "node:test";
import assert from "node:assert/strict";
import { esopSendProblem } from "./esop-guard";

/* 0337: sample names only */
const holders = new Map([["h1", { name: "Alex Lim", email: "alex@example.com" }]]);
const doc = (signers: Array<{ name: string; email: string; role: string }>, title = "Alex Lim | Option Certificate Tranche 2", esopHolderId: string | null = "h1") => ({ title, esopHolderId, signers });
const ap = { name: "Founders Doc", email: "administrator@foundersdoc.com", role: "Approver" };
const dir = { name: "Dana Director", email: "dana@example.com", role: "Director" };

test("a matched certificate to the holder's own email is fine (with or without the approver)", () => {
  assert.equal(esopSendProblem([doc([ap, dir, { name: "Alex Lim", email: "Alex@Example.com", role: "Option Holder" }])], holders), null);
  assert.equal(esopSendProblem([doc([dir, { name: "Alex Lim", email: "alex@example.com", role: "Option Holder" }])], holders), null);
});

test("a matched certificate going to someone else's email is refused", () => {
  const p = esopSendProblem([doc([ap, dir, { name: "Alex Lim", email: "me.personal@example.org", role: "Option Holder" }])], holders);
  assert.match(p ?? "", /holder's own email/);
});

test("a matched certificate that looks like a test is refused, even without the dashboard", () => {
  assert.match(esopSendProblem([doc([dir, { name: "TEST Alex", email: "alex@example.com", role: "Option Holder" }])], holders) ?? "", /looks like a test/);
  assert.match(esopSendProblem([doc([dir, { name: "Alex Lim", email: "alex@example.com", role: "Option Holder" }], "Simulation – Alex Lim")], null) ?? "", /looks like a test/);
  /* the Approver row is Founders Doc's own and never counts */
  assert.equal(esopSendProblem([doc([ap, dir, { name: "Alex Lim", email: "alex@example.com", role: "Option Holder" }])], null), null);
});

test("unmatched documents (tests, other PDFs) are never checked", () => {
  assert.equal(esopSendProblem([doc([{ name: "TEST X", email: "me@example.org", role: "Signer" }], "TEST", null)], holders), null);
});

test("a holder missing from the dashboard, or without an email, is refused", () => {
  assert.match(esopSendProblem([doc([dir], "Cert", "h9")], holders) ?? "", /wasn't found/);
  assert.match(esopSendProblem([doc([dir])], new Map([["h1", { name: "Alex Lim", email: null }]])) ?? "", /no email/);
});
