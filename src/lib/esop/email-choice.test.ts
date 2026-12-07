import { test } from "node:test";
import assert from "node:assert/strict";
import { choiceLink, choiceWords, readChoice } from "./email-choice";

/* 0343: sample names only */
test("a button's link reads back as the same choice", () => {
  const c = { company: "example", ref: "B8-T2", q: "finance-copy" as const, a: "yes" as const, by: "Alex", name: "Sam" };
  const u = new URL(choiceLink("https://foundersdoc.com", c));
  assert.equal(u.pathname, "/approve/choice");
  assert.deepEqual(readChoice(Object.fromEntries(u.searchParams)), c);
  assert.match(choiceWords(c).slack, /Alex pressed \*Yes, include Sam\*/);
});

test("only the listed questions and answers, with plain names", () => {
  const ok = { c: "example", r: "B8-T2", q: "finance-copy", a: "no", by: "Alex", n: "Sam" };
  assert.ok(readChoice(ok));
  assert.equal(readChoice({ ...ok, q: "delete-everything" }), null);
  assert.equal(readChoice({ ...ok, a: "maybe" }), null);
  assert.equal(readChoice({ ...ok, by: "<script>" }), null);
  assert.equal(readChoice({ ...ok, n: "Sam https://x.example" }), null);
  assert.equal(readChoice({ ...ok, r: "drop table" }), null);
  assert.equal(readChoice({ ...ok, c: "../x" }), null);
  assert.ok(readChoice({ c: "example", r: "B8-T2", q: "premium", a: "yes", by: "Alex" }));
  assert.equal(readChoice({ c: "example", r: "B8-T2", q: "premium", a: "no", by: "Alex" }), null);
});

test("0344: choosing a tier (Standard or Premium) is one of the listed answers", () => {
  const base = { c: "example", r: "B8-T2", q: "plan", by: "Alex" };
  const s = readChoice({ ...base, a: "standard" });
  const p = readChoice({ ...base, a: "premium" });
  assert.ok(s && p);
  assert.match(choiceWords(s!).slack, /requested \*Standard\*/);
  assert.match(choiceWords(p!).slack, /requested \*Premium\*/);
  assert.equal(readChoice({ ...base, a: "gold" }), null);
});
