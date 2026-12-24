import { test } from "node:test";
import assert from "node:assert/strict";
import { clientFilePaths, forClientView } from "./client-view";
import { visitLine, visitStep } from "./visits";
import type { CosecCompany } from "./types";

const c: CosecCompany = {
  slug: "kestrel",
  name: "Kestrel Trading Pte. Ltd.",
  fye: "06-30",
  data: {
    filings: [
      { fye: "2026-06-30", kind: "agm", check: true, note: "team note: ask the other firm" },
      { fye: "2026-06-30", kind: "ar", note: "Filed, ack. no. on file" },
    ],
    agmPlans: [{ fye: "2026-06-30", ways: ["physical"] } as never],
    senderId: "harbour",
    clientEmails: ["@kestrel.example"],
    documents: [{ title: "Bizfile", folder: "Bizfile", path: "kestrel/a/1-bizfile.pdf" }, { title: "Team", folder: "Other", path: "kestrel/b/1-team.pdf", teamOnly: true }],
    people: [{ name: "Ann Lee", role: "Director" } as never],
    history: [{ date: "2026-12-01", text: "Bizfile added" }],
  },
};

test("a client's own login is sent only the client's parts of the file", () => {
  const v = forClientView(c);
  assert.equal(v.data.agmPlans, undefined);
  assert.equal(v.data.senderId, undefined);
  assert.equal(v.data.clientEmails, undefined);
  assert.equal(v.data.filings?.[0].note, undefined, "a 'to confirm' filing loses the team's note");
  assert.equal(v.data.filings?.[1].note, "Filed, ack. no. on file", "a client-facing note stays");
  assert.equal(v.data.filings?.length, 2);
  assert.deepEqual(v.data.people, c.data.people);
  assert.deepEqual(v.data.history, c.data.history);
  assert.equal(c.data.senderId, "harbour", "the stored file is not changed");
});

test("a client may open its documents and the files of emails shown to it, nothing else", () => {
  const ok = clientFilePaths(c, [{ attachments: [{ name: "a.pdf", size: 1, type: "application/pdf", path: "kestrel/e/1-a.pdf" }] }]);
  assert.ok(ok.has("kestrel/a/1-bizfile.pdf"));
  assert.ok(ok.has("kestrel/e/1-a.pdf"));
  assert.ok(!ok.has("kestrel/b/1-team.pdf"));
  assert.ok(!ok.has("harlow/a/1-bizfile.pdf"));
});

test("visits: first time, a moment later, a new visit, back after hours", () => {
  const t0 = Date.parse("2026-12-23T08:00:00Z");
  assert.deepEqual(visitStep(null, t0), { write: true, visits: 1, notify: "first" });
  const row = { first_at: "2026-12-23T08:00:00Z", last_at: "2026-12-23T08:00:00Z", visits: 1 };
  assert.deepEqual(visitStep(row, t0 + 2 * 60_000), { write: false });
  assert.deepEqual(visitStep(row, t0 + 10 * 60_000), { write: true, visits: 1, notify: null });
  assert.deepEqual(visitStep(row, t0 + 45 * 60_000), { write: true, visits: 2, notify: null });
  assert.deepEqual(visitStep(row, t0 + 7 * 3_600_000), { write: true, visits: 2, notify: "back" });
  /* just signed in again: the sign-in was already announced */
  assert.deepEqual(visitStep(row, t0 + 7 * 3_600_000, new Date(t0 + 7 * 3_600_000 - 60_000).toISOString()), { write: true, visits: 2, notify: null });
  assert.equal(visitLine(null), "Not opened yet");
  assert.equal(visitLine({ last_at: "2026-12-23T08:45:00Z", visits: 3 }), "Last opened 23 Dec 2026, 16:45 · 3 visits");
});

test("0443: an officer who ceased with the date not on file is a former officer, shown as such", async () => {
  const { current, isFormer } = await import("./checks");
  const { registersOf } = await import("./registers");
  const people = [
    { name: "Sample Secretary One", role: "Secretary", appointed: "2020-01-01", ceasedUndated: true },
    { name: "Sample Secretary Two", role: "Secretary", appointed: "2026-06-01" },
  ];
  assert.equal(isFormer(people[0]), true);
  assert.deepEqual(current(people).map((p) => p.name), ["Sample Secretary Two"]);
  const sec = registersOf({ slug: "x", name: "X", fye: "06-30", data: { people } } as never).find((r) => r.key === "secretaries")!;
  assert.deepEqual(sec.rows.find((r) => r[0] === "Sample Secretary One")!.slice(4), ["Date not on file", "Ceased"]);
  assert.deepEqual(sec.rows.find((r) => r[0] === "Sample Secretary Two")!.slice(4), ["", "Current"]);
});
