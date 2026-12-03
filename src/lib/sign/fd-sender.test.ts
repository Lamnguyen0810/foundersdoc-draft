import { emptyStore } from "./test-guard";
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { signStore, type SignStore } from "./store";
import { createSend, voidEnvelope } from "./service";

/* 0336 (Lam, 3 Dec 2026): a Founders Doc send made from an admin's own login shows "Founders Doc" on the
   audit trail (printed on the signed copy) and in Slack, never that login. Sample addresses only. */

beforeEach(() => emptyStore());

test("the audit trail says Founders Doc sent it and cancelled it, not the admin's login", async () => {
  const s = signStore() as SignStore;
  process.env.SIGN_HOOK_URL = "https://hooks.zapier.com/hooks/catch/0/test/";
  globalThis.fetch = (async () => new Response("{}", { status: 200 })) as typeof fetch;
  const d = await PDFDocument.create();
  d.addPage([595, 842]);
  const bytes = await d.save();
  const res = await createSend(s, {
    docs: [{ title: "Option Certificate", fileName: "c.pdf", bytes, esopHolderId: null, esopTranche: null, signers: [{ name: "Alex Tan", email: "alex@example.com", role: "Director" }], fields: [{ position: 1, kind: "signature", page: 1, x: 0.1, y: 0.2, w: 0.3, h: 0.05 }] }],
    batch: false,
    message: null,
    createdBy: "someone.personal@example.com",
    origin: "http://localhost:3000",
    who: { ip: null, ua: null },
  });
  const id = res.envelopeIds[0];
  assert.equal((await s.envelope(id))?.created_by, "someone.personal@example.com");
  await voidEnvelope(s, id, { ip: null, ua: null }, "Founders Doc");
  const shown = (await s.events(id)).filter((e) => e.event === "created" || e.event === "voided").map((e) => e.detail);
  assert.deepEqual(shown, ["Founders Doc", "Founders Doc"]);
  assert.ok(!(await s.events(id)).some((e) => (e.detail ?? "").includes("someone.personal")));
});
