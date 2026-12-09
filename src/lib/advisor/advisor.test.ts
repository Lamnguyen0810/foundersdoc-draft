/**
 * The advisor agreement: what each level puts in, and the checks.
 * Run: npm run test:advisor
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemble } from "./assemble";
import { ruleChecks } from "./checks";
import { blocksToText } from "../termsheet/render";
import { ADVISOR_QUESTIONNAIRE } from "./data/questionnaire";
import type { Answers, Party } from "./types";

const company: Party = { name: "TEST Co Pte. Ltd.", kind: "company", id_no: "202312345A", address: "1 Test Street, Singapore 123456", email: "admin@test.co", signatory_name: "TEST Director", signatory_title: "Director" };
const advisor: Party = { name: "TEST Advisor", kind: "individual", id_no: "S0000000X", address: "2 Advisor Road, Singapore 654321", email: "advisor@test.co" };
const base: Answers = { AA1: "company", AA2: "key", AA2a: "fundraising", AA3: "advice on fundraising strategy", AA6a: "4 hours per month", AA17a: "2,000", AA19: "10,000" };

function draft(answers: Answers) {
  const out = assemble({ answers: { ...base, ...answers }, company, advisor, date: "2026-12-09" });
  return { ...out, text: blocksToText(out.blocks) };
}

test("Basic: cash only, no IP clause, no Schedule 1", () => {
  const d = draft({ AA0: "basic" });
  assert.match(d.text, /ADVISOR AGREEMENT/);
  assert.match(d.text, /TEST Co Pte\. Ltd\./);
  assert.doesNotMatch(d.text, /SCHEDULE 1/);
  assert.doesNotMatch(d.text, /Intellectual Property/);
  assert.deepEqual(d.missing, []);
});

test("Standard with options: Schedule 1, vesting and the IP clause", () => {
  const d = draft({ AA0: "standard", AA15: "cash_options" });
  assert.match(d.text, /SCHEDULE 1/);
  assert.match(d.text, /Intellectual Property/);
  assert.match(d.text, /10,000/);
  assert.deepEqual(d.missing, []);
});

test("Complex with shares: board seat, call option terms, fixed term", () => {
  const d = draft({ AA0: "complex", AA16: "cash_shares", AA5: "yes", AA22: "before", AA28: "agreed", AA28a: "1,000", AA14: "fixed" });
  assert.match(d.text, /SCHEDULE 1/);
  assert.match(d.text, /\[Signing Page\]/i);
  assert.doesNotMatch(d.text, /\{\{/, "no markup left over");
  assert.deepEqual(d.missing, []);
});

test("no level leaves {{markup}} or a blank 'undefined'", () => {
  for (const lv of ["basic", "standard", "complex"]) {
    const d = draft({ AA0: lv, AA15: "cash_options", AA16: "cash_options" });
    assert.doesNotMatch(d.text, /\{\{|undefined|NaN/, lv);
  }
});

test("missing time commitment at Standard is reported, not drafted blank", () => {
  const out = assemble({ answers: { ...base, AA0: "standard", AA6a: "" }, company, advisor, date: "2026-12-09" });
  assert.deepEqual(out.missing, ["the time commitment"]);
});

test("the same name on both sides is a red flag", () => {
  const { flags } = ruleChecks({ ...base, AA0: "basic" }, company, { ...advisor, name: company.name });
  assert.ok(flags.some((f) => f.level === "red"));
});

test("clean answers have no red flag", () => {
  const { flags } = ruleChecks({ ...base, AA0: "standard" }, company, advisor);
  assert.ok(!flags.some((f) => f.level === "red"));
});

test("every question id is AA-numbered and unique", () => {
  const ids = ADVISOR_QUESTIONNAIRE.questions.map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^AA\d+[a-z]?$/);
});

test("the page is laid out as the master: cover, contents, tables, User Notes", async () => {
  const { advisorPageHtml, withNotesBox } = await import("./page-html");
  const { blocksToHtml } = await import("../termsheet/render");
  const out = assemble({ answers: { ...base, AA0: "complex", AA16: "cash_shares", AA22: "before", AA28: "agreed", AA28a: "1,000" }, company, advisor, date: "2026-12-09" });
  const page = advisorPageHtml(blocksToHtml(out.blocks));
  assert.match(page, /class="doc-cover-title">ADVISOR AGREEMENT</);
  assert.equal((page.match(/class="doc-toc-row/g) ?? []).length, 9, "8 clauses and Schedule 1");
  assert.match(page, /<table class="doc-table doc-keyterms"/);
  assert.match(page, /<table class="doc-table doc-schedule"/);
  assert.match(page, /id="toc_1"/);
  assert.equal(advisorPageHtml(page), page, "laid out once");
  const boxed = withNotesBox(withNotesBox(page, [{ title: "A", reason: "B." }]), [{ title: "C", reason: "D." }]);
  assert.equal((boxed.match(/doc-userbox"/g) ?? []).length, 1, "one box");
  assert.match(boxed, /<b>C\.<\/b> D\./);
});
