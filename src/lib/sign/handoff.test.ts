import { test } from "node:test";
import assert from "node:assert/strict";
import { codeOk, expired, handoffName } from "./handoff-core";

test("handover code: 32 base64url characters only", () => {
  assert.ok(codeOk("A".repeat(32)));
  assert.ok(codeOk("aZ09_-aZ09_-aZ09_-aZ09_-aZ09_-ab"));
  assert.ok(!codeOk("A".repeat(31)));
  assert.ok(!codeOk("A".repeat(31) + "/"));
  assert.ok(!codeOk(undefined));
});

test("handover name: the Word file's name as a PDF, no folders or odd characters", () => {
  assert.equal(handoffName("C:\\Users\\x\\Documents\\Acme SHA final.docx"), "Acme SHA final.pdf");
  assert.equal(handoffName("https://contoso.sharepoint.com/sites/a/Shared%20Docs/LoE (v2).docx"), "LoE (v2).pdf");
  assert.equal(handoffName("../../etc/passwd"), "passwd.pdf");
  assert.equal(handoffName("<script>.docx"), "script.pdf");
  assert.equal(handoffName(""), "Document.pdf");
  assert.equal(handoffName(null), "Document.pdf");
});

test("handover expires after 15 minutes", () => {
  const now = Date.parse("2026-12-17T10:00:00Z");
  assert.equal(expired("2026-12-17T09:46:00Z", now), false);
  assert.equal(expired("2026-12-17T09:44:00Z", now), true);
});
