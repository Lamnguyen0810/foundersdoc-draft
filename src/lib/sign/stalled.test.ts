import { test } from "node:test";
import assert from "node:assert/strict";
import { stalledLine } from "./stalled";

const base = { site: "https://foundersdoc.com", envelopeId: "abc", position: 1, signers: 1, viewed: true, days: 6 };

test("0396: Founders Doc's own request shows the document and who has not signed, linked to the request", () => {
  assert.equal(
    stalledLine({ ...base, ownerEmail: null, ownerName: null, title: "Acme Pte. Ltd. | Letter of Engagement", signerName: "Jane Sample", position: 2, signers: 3 }),
    "• <https://foundersdoc.com/fd-sign/d/abc|Acme Pte. Ltd. – Letter of Engagement> · Jane Sample (signer 2 of 3) · opened, not signed · 6 days",
  );
  assert.equal(
    stalledLine({ ...base, ownerEmail: null, ownerName: null, title: "Acme & Co NDA", signerName: "John Sample", viewed: false }),
    "• <https://foundersdoc.com/fd-sign/d/abc|Acme and Co NDA> · John Sample · not opened · 6 days",
  );
});

test("0396: a customer's own request still shows only the sender and the signer's place", () => {
  const line = stalledLine({ ...base, ownerEmail: "owner@acme.example", ownerName: "Acme Owner", title: "Secret deal", signerName: "Jane Sample", signers: 2 });
  assert.equal(line, "• Acme Owner's request · signer 1 of 2 · opened, not signed · 6 days");
  assert.doesNotMatch(line, /Secret deal|Jane Sample|@/);
});

test("0396: long titles are cut, and an empty title falls back to the ESOP ref or a plain label", () => {
  const long = stalledLine({ ...base, ownerEmail: null, ownerName: null, title: "x".repeat(200), signerName: "A" });
  assert.ok(long.includes(`${"x".repeat(89)}…>`));
  assert.match(stalledLine({ ...base, ownerEmail: null, ownerName: null, title: " ", signerName: "A", esopRef: "B8-T2" }), /\|ESOP B8-T2 certificate>/);
});
