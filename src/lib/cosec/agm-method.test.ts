import { test } from "node:test";
import assert from "node:assert/strict";
import { agmEmail, agmPaperValues, checkAnswer, checkWays, clausesOf, mergeAi, planOf, readByRule, suggestedWays, withPlan } from "./agm-method";
import { PRECEDENTS } from "./precedents";
import type { CosecCompany } from "./types";

/* Made-up company, people and constitutions only. */
const company: CosecCompany = {
  slug: "harlow-test",
  name: "Harlow Consulting Pte. Ltd.",
  uen: "202400002B",
  fye: "06-30",
  registeredOffice: "10 Anson Walk, #02-02, Singapore 079903",
  data: { people: [{ name: "Ethan Goh", role: "Director" }], shareholders: [{ name: "Ethan Goh", shares: 1000 }] },
};

const ALLOWS = `CONSTITUTION OF HARLOW CONSULTING PTE. LTD.
1. Interpretation
In this Constitution the Act means the Companies Act 1967.
44. Notice of general meetings
At least 14 days' notice of every general meeting shall be given to the members, stating the place, day and hour of the meeting.
45. Quorum
Two members present in person or by proxy shall be a quorum for a general meeting.
46. Meetings by electronic means
A general meeting may be held at more than one place using virtual meeting technology which allows the members taking part to hear each other and vote.
52. Resolutions in writing
A resolution in writing signed by members holding the required majority of voting rights shall be as valid as if passed at a general meeting, in accordance with section 184A of the Act.
60. The Company may by resolution of all the members dispense with the holding of annual general meetings.`;

const EXCLUDES = `CONSTITUTION OF KESTREL TRADING PTE. LTD.
10. General meetings
Every general meeting shall be held at such place in Singapore as the directors decide, and notice shall be given to every member.
11. Section 173J of the Act shall not apply to the Company, and no general meeting shall be held using virtual meeting technology.
12. No resolution of the members may be passed by written means; every resolution of the members shall be passed at a general meeting.
13. A quorum is two members present in person.`;

const SILENT = `CONSTITUTION OF ALDER LOGISTICS PTE. LTD.
1. The directors shall manage the business of the Company.
2. Notice of a general meeting shall state the place, date and time of the meeting.
3. Two members present in person form a quorum at a general meeting.
4. The chairperson of the board presides at every general meeting.
5. The Company may by ordinary resolution appoint or remove a director.`;

test("clauses are split by their numbers", () => {
  const cl = clausesOf(ALLOWS);
  assert.ok(cl.some((c) => c.ref === "46" && /virtual meeting technology/.test(c.text)));
  assert.ok(cl.some((c) => c.ref === "52" && /section 184A/.test(c.text)));
});

test("a constitution that allows all three ways", () => {
  const r = readByRule(ALLOWS, "Constitution.pdf", "2026-12-23");
  const by = Object.fromEntries(r.findings.map((f) => [f.way, f]));
  assert.equal(by.physical.status, "allowed");
  assert.equal(by.virtual.status, "allowed");
  assert.equal(by.virtual.clause, "Clause 46");
  assert.equal(by.written.status, "allowed");
  assert.equal(by.written.clause, "Clause 52");
  assert.match(by.written.quote ?? "", /resolution in writing/);
  assert.ok(r.notes.some((n) => /Clause 60/.test(n) && /dispens/.test(n)));
  assert.deepEqual(suggestedWays(r), ["physical", "virtual", "written"]);
});

test("a constitution that excludes virtual meetings and written resolutions", () => {
  const r = readByRule(EXCLUDES, "Constitution.docx", "2026-12-23");
  const by = Object.fromEntries(r.findings.map((f) => [f.way, f]));
  assert.equal(by.physical.status, "allowed");
  assert.equal(by.virtual.status, "not-allowed");
  assert.equal(by.virtual.clause, "Clause 11");
  assert.equal(by.written.status, "not-allowed");
  assert.equal(by.written.clause, "Clause 12");
  assert.deepEqual(suggestedWays(r), ["physical"]);
});

test("a silent constitution: virtual allowed by the Act, written left for the team to decide", () => {
  const r = readByRule(SILENT, "Constitution.pdf", "2026-12-23");
  const by = Object.fromEntries(r.findings.map((f) => [f.way, f]));
  assert.equal(by.virtual.status, "allowed");
  assert.match(by.virtual.why, /173J/);
  assert.equal(by.written.status, "check");
  assert.deepEqual(suggestedWays(r), ["physical", "virtual"]);
});

test("the AI's reading is kept only where its quote is in the text", () => {
  const rules = readByRule(SILENT, "Constitution.pdf", "2026-12-23");
  const ai = JSON.stringify({
    ways: [
      { way: "physical", status: "allowed", clause: "2", quote: "Notice of a general meeting shall state the place, date and time of the meeting.", why: "Meetings at a place are provided for." },
      { way: "written", status: "allowed", clause: "9", quote: "Members may sign written resolutions at any time.", why: "Made up." },
    ],
    notes: ["Quorum is two members present in person (clause 3)."],
  });
  const m = mergeAi(rules, ai, SILENT);
  const by = Object.fromEntries(m.findings.map((f) => [f.way, f]));
  assert.equal(m.source, "ai");
  assert.equal(by.physical.clause, "Clause 2");
  assert.match(by.physical.quote ?? "", /place, date and time/);
  /* a made-up quote is dropped, and a disagreement is left for the team */
  assert.equal(by.written.status, "check");
  assert.ok(!by.written.quote);
  assert.ok(m.notes.some((n) => /not in the constitution/.test(n)));
  assert.ok(m.notes.some((n) => /Quorum is two members/.test(n)));
  /* an answer that is not JSON falls back to the rules */
  assert.equal(mergeAi(rules, "sorry, I cannot", SILENT).source, "rules");
});

test("the email offers only the confirmed ways, at most 3, one button each", () => {
  const e = agmEmail(company, "2026-06-30", ["written", "physical"], "https://foundersdoc.com/cosec/agm/abc");
  assert.equal(e.subject, "Founders Doc Cosec: How will the AGM be held? | Harlow Consulting Pte. Ltd. | FYE 30 June 2026");
  assert.equal(agmEmail({ ...company, data: { shortName: "Harlow" } }, "2026-06-30", ["physical"], "https://foundersdoc.com/cosec/agm/abc").subject, "FD x Harlow Cosec: How will the AGM be held? | FYE 30 June 2026");
  assert.match(e.html, /cosec\/agm\/abc\?way=physical/);
  assert.match(e.html, /cosec\/agm\/abc\?way=written/);
  assert.doesNotMatch(e.html, /\?way=virtual/);
  assert.ok(e.html.indexOf("way=physical") < e.html.indexOf("way=written"));
  assert.match(e.html, /Kind regards,/);
  assert.match(e.text, /1\. Physical meeting: https/);
  assert.deepEqual(checkWays(["virtual", "virtual", "x", "physical"]), ["physical", "virtual"]);
  assert.throws(() => checkWays([]));
});

test("checking an answer", () => {
  const today = "2026-12-23";
  assert.equal(checkAnswer({ way: "virtual" }, ["physical"], today).ok, false);
  assert.equal(checkAnswer({ way: "written" }, ["written"], today).ok, true);
  const noVenue = checkAnswer({ way: "physical", date: "2027-01-15", time: "10am", venue: "" }, ["physical"], today);
  assert.equal(noVenue.ok, false);
  const past = checkAnswer({ way: "physical", date: "2026-12-01", time: "10am", venue: "10 Anson Walk, Singapore" }, ["physical"], today);
  assert.equal(past.ok, false);
  const ok = checkAnswer({ way: "physical", date: "2027-01-15", time: "10am", venue: "10 Anson Walk, #02-02, Singapore 079903" }, ["physical", "virtual"], today);
  assert.ok(ok.ok && ok.answer.venue?.startsWith("10 Anson"));
  const badLink = checkAnswer({ way: "virtual", date: "2027-01-15", time: "10am", link: "javascript:alert(1)" }, ["virtual"], today);
  assert.equal(badLink.ok, false);
});

test("the answer fills the AGM papers' date, time and venue, and the checks follow it", () => {
  const def = PRECEDENTS.find((p) => p.id === "agm-papers")!;
  const before = def.defaults(company, "2026-12-23");
  assert.equal(before.agmDate, "");
  assert.ok(def.checks!(company, before).some((x) => /not been confirmed/.test(x)));

  const answered = withPlan(company, "2026-06-30", (p) => ({ ...p, ways: ["physical"], answer: { way: "physical", date: "2027-01-15", time: "10am", venue: "21 Marlow Lane, Singapore 049123", on: "2026-12-23" } }));
  assert.equal(planOf(answered, "2026-06-30")?.answer?.way, "physical");
  const v = def.defaults(answered, "2026-12-23");
  assert.equal(v.agmDate, "2027-01-15");
  assert.equal(v.time, "10am");
  assert.equal(v.venue, "21 Marlow Lane, Singapore 049123");
  assert.ok(!def.checks!(answered, v).some((x) => /not been confirmed/.test(x)));

  const written = withPlan(company, "2026-06-30", (p) => ({ ...p, answer: { way: "written", on: "2026-12-23" } }));
  assert.deepEqual(agmPaperValues(written, "2026-06-30"), {});
  assert.ok(def.checks!(written, def.defaults(written, "2026-12-23")).some((x) => /resolutions in writing/.test(x)));
});
