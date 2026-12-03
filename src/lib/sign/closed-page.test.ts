import { test } from "node:test";
import assert from "node:assert/strict";
import { closedWords } from "./closed-page";

test("a cancelled request says so at the top and in the order", () => {
  const w = closedWords("voided", "Founders Doc");
  assert.equal(w?.heading, "This request was cancelled");
  assert.equal(w?.pending, "Cancelled");
  assert.doesNotMatch(w?.sub ?? "", /approve now|sign now|turn/i);
});

test("an expired link says so", () => {
  assert.equal(closedWords("expired")?.heading, "This link has expired");
});

test("open, waiting and signed requests are unchanged", () => {
  for (const s of ["ready", "waiting", "signed"] as const) assert.equal(closedWords(s), null);
});
