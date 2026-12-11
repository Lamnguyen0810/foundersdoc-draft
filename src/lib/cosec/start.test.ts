import { test } from "node:test";
import assert from "node:assert/strict";
import { deadlinesFor } from "./deadlines";
import { checkStart, ownData, previewSlug, startCompany } from "./start";
import { checkCompany } from "./validate";

const TODAY = "2026-12-11";
const ok = { name: " Sample Trading Pte. Ltd. ", fye: "06-30", uen: "202612345a", incorporated: "2026-01-05", agree: true };

test("sign-up: the name and the financial year end are enough; the note must be ticked", () => {
  const r = checkStart(ok, TODAY);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual([r.input.name, r.input.uen, r.input.fye, r.input.data.history], ["Sample Trading Pte. Ltd.", "202612345A", "06-30", [{ date: TODAY, text: "Dashboard created" }]]);
  assert.equal(checkStart({ name: "Sample Pte. Ltd.", fye: "12-31", agree: true }, TODAY).ok, true);
  for (const [bad, why] of [
    [{ ...ok, agree: false }, /tick the box/],
    [{ ...ok, name: " " }, /company's name/],
    [{ ...ok, fye: "13-01" }, /financial year end/],
    [{ ...ok, incorporated: "2027-01-01" }, /past date/],
    [{ ...ok, uen: "12" }, /UEN/],
    [null, /Nothing/],
  ] as const) {
    const x = checkStart(bad, TODAY);
    assert.equal(x.ok, false);
    if (!x.ok) assert.match(x.error, why);
  }
});

test("sign-up: what only Founders Doc sets is never taken from the form", () => {
  const d = ownData({ people: [{ name: "Sample Director", role: "Director" }], invoices: [{ number: "FAKE" }], retainer: { period: "x" }, clientEmails: ["@x.example"], esopCard: true, requests: [{ id: "R-0001" }], documents: [{ title: "Bizfile", folder: "Bizfile" }, { title: "Planted", folder: "Other", path: "other-client/11111111-1111-4111-8111-111111111111/1-a.pdf" }], history: [{ date: "2020-01-01", text: "Made up" }] }, TODAY);
  assert.deepEqual(Object.keys(d).sort(), ["documents", "history", "people"]);
  assert.equal("trackFrom" in ownData({ trackFrom: "1990-01-01" }, TODAY), false);
  assert.deepEqual(d.documents?.map((x) => x.title), ["Bizfile"]);
  assert.deepEqual(d.history, [{ date: TODAY, text: "Dashboard created" }]);
  assert.deepEqual(ownData("nonsense", TODAY), { documents: [], history: [{ date: TODAY, text: "Dashboard created" }] });
});

test("sign-up: the new dashboard is the owner's, saves like any file, and has its deadlines from day one", () => {
  const r = checkStart(ok, TODAY);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const c = startCompany(r.input, previewSlug(r.input.name, 1), "owner-1");
  assert.deepEqual([c.slug, c.managed, c.ownerId, c.status], ["sample-trading-pte-ltd-00001", "self", "owner-1", "Live"]);
  assert.equal(checkCompany(c).ok, true);
  /* Saving through the usual route never carries who keeps the file: only the database sets that. */
  const saved = checkCompany(c);
  assert.equal(saved.ok && "managed" in saved.company, false);
  const due = deadlinesFor(c, TODAY).filter((d) => d.fye === "2027-06-30").map((d) => d.kind).sort();
  assert.deepEqual(due, ["agm", "ar", "eci", "tax"]);
  assert.equal(checkCompany({ ...c, slug: "start" }).ok, false);
});

test("sign-up: an older company is not met by years of overdue filings", () => {
  const r = checkStart({ name: "Old Sample Pte. Ltd.", fye: "12-31", incorporated: "2015-03-01", agree: true }, TODAY);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const c = startCompany(r.input, "old-sample-00001", "owner-1");
  const d = deadlinesFor(c, TODAY);
  /* Only the last closed year (FY2025) and the one running (FY2026). */
  assert.deepEqual([...new Set(d.map((x) => x.fye))], ["2025-12-31", "2026-12-31"]);
  assert.equal(d.filter((x) => x.status === "overdue").length, 0);
  /* What FY2025 would show as past due is "To confirm": we do not know, so we do not say it was missed. */
  assert.deepEqual(d.filter((x) => x.status === "check").map((x) => `${x.fye} ${x.kind}`).sort(), ["2025-12-31 agm", "2025-12-31 ar", "2025-12-31 eci", "2025-12-31 tax"]);
  assert.equal(checkCompany(c).ok, true);
});

test("sign-up: a company whose first year has not closed starts at incorporation", () => {
  const r = checkStart({ name: "New Sample Pte. Ltd.", fye: "09-30", incorporated: "2026-11-02", agree: true }, TODAY);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const d = deadlinesFor(startCompany(r.input, "new-sample-00001", "owner-1"), TODAY);
  assert.deepEqual([...new Set(d.map((x) => x.fye))], ["2027-09-30"]);
  assert.equal(d.filter((x) => x.status === "overdue" || x.status === "check").length, 0);
});

test("deadlines: a Founders Doc client's file is listed from incorporation, as before", () => {
  const c = { slug: "x", name: "x", fye: "12-31", incorporated: "2023-03-01", data: {} };
  assert.deepEqual([...new Set(deadlinesFor(c, TODAY).map((x) => x.fye))], ["2023-12-31", "2024-12-31", "2025-12-31", "2026-12-31"]);
});
