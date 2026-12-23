import test from "node:test";
import assert from "node:assert/strict";
import { isPublic } from "../supabase/middleware";

/* 0437: the fact-check link opens without signing in (the page checks the link itself); the dashboards do not. */
test("fact-check page and its server are public", () => {
  assert.equal(isPublic("/cosec/fact-check/abc123"), true);
  assert.equal(isPublic("/api/cosec/factcheck"), true);
});

test("dashboards and team pages still need a sign-in", () => {
  assert.equal(isPublic("/cosec/tapmad-holdings"), false);
  assert.equal(isPublic("/cosec/sending"), false);
  assert.equal(isPublic("/api/cosec/files"), false);
  assert.equal(isPublic("/cosec/fact-checkx"), false);
});
