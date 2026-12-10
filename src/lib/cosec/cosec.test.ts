import { test } from "node:test";
import assert from "node:assert/strict";
import { deadlinesFor, fyes, invoiceStatus, nextDeadline } from "./deadlines";
import { DEMO_COSEC } from "./demo";

test("FYEs from incorporation: the first FYE after it, up to the next one ahead", () => {
  assert.deepEqual(fyes({ fye: "06-30", incorporated: "2025-11-13" }, "2026-12-10"), ["2026-06-30", "2027-06-30"]);
});

test("deadlines from a 30 June FYE: ECI 3 months, AGM 6, annual return 7, Form C-S 30 Nov of the YA", () => {
  const d = deadlinesFor(DEMO_COSEC, "2026-12-10");
  const fy27 = Object.fromEntries(d.filter((x) => x.fye === "2027-06-30").map((x) => [x.kind, x.due]));
  assert.deepEqual(fy27, { eci: "2027-09-30", agm: "2027-12-31", ar: "2028-01-31", tax: "2028-11-30" });
  assert.ok(d.filter((x) => x.fye === "2026-06-30").every((x) => x.status === "done"), "FY2026 all filed");
  assert.equal(nextDeadline(d)?.kind, "eci");
});

test("not filed and past due is overdue; within 30 days is soon", () => {
  const c = { ...DEMO_COSEC, data: { ...DEMO_COSEC.data, filings: [] } };
  assert.equal(deadlinesFor(c, "2026-12-10").find((x) => x.kind === "ar" && x.fye === "2026-06-30")?.status, "later", "due 31 Jan 2027");
  assert.equal(deadlinesFor(c, "2027-02-05").find((x) => x.kind === "ar" && x.fye === "2026-06-30")?.status, "overdue");
  assert.equal(deadlinesFor(c, "2027-09-05").find((x) => x.kind === "eci" && x.fye === "2027-06-30")?.status, "soon");
});

test("invoice status", () => {
  assert.equal(invoiceStatus({ due: "2026-10-08" }, "2026-12-10"), "overdue");
  assert.equal(invoiceStatus({ due: "2026-10-08", paid: "2026-10-05" }, "2026-12-10"), "paid");
  assert.equal(invoiceStatus({ due: "2026-12-20" }, "2026-12-10"), "due");
});

test("a filing marked to check shows To confirm, not Overdue, and is not the next deadline", () => {
  const c = { ...DEMO_COSEC, data: { ...DEMO_COSEC.data, filings: [{ fye: "2026-06-30", kind: "eci" as const, check: true, note: "Nil ECI – waiver to confirm" }] } };
  const d = deadlinesFor(c, "2026-12-10");
  const eci = d.find((x) => x.kind === "eci" && x.fye === "2026-06-30");
  assert.equal(eci?.status, "check");
  assert.notEqual(nextDeadline(d)?.kind === "eci" && nextDeadline(d)?.fye === "2026-06-30", true);
});
