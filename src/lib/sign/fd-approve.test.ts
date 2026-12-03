import { emptyStore } from "./test-guard";
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { signStore, type SignStore } from "./store";
import { codeNeeded, createSend, remindDaily, submitSignature, viewForToken } from "./service";
import { isReviewer, reviewLabel, reviewers } from "./esop-review-label";
import { esopSubject } from "@/lib/esop/subjects";

/* 0332 (Rachel, 3 Dec 2026): Founders Doc approves a vesting's certificates first, then they go to the
   Director, then to each holder. Sample names only. */

beforeEach(() => emptyStore());

test("the approver's subject, and who counts as Founders Doc's approver", () => {
  assert.equal(esopSubject("review", { company: "Example", vest_date_text: "1 Dec 2026", count: 3 }), "FD x Example ESOP: Please Approve 3 Option Certificates | Vesting 1 Dec 2026");
  assert.deepEqual(reviewers(""), ["administrator@foundersdoc.com"]);
  assert.equal(isReviewer("Administrator@FoundersDoc.com", ""), true);
  assert.equal(isReviewer("director@example.com", ""), false);
  assert.equal(isReviewer("ops@foundersdoc.com", "ops@foundersdoc.com, administrator@foundersdoc.com"), true);
});

test("documents shown to the approver: Letter of Grant first, then certificates by tranche", () => {
  const l = [
    reviewLabel("certificate", 2, "x.pdf", null),
    reviewLabel("letter_of_grant", null, "Supplemental LoG.pdf", null),
    reviewLabel("certificate", 1, "x.pdf", null),
    reviewLabel("letter_of_grant", null, "LoG.pdf", null),
    reviewLabel("certificate", 2, "Top-up cert.pdf", null),
  ].sort((a, b) => a.order - b.order);
  assert.deepEqual(
    l.map((x) => x.text),
    ["Letter of Grant", "Top-up Letter of Grant", "Option Certificate · Tranche 1", "Option Certificate · Tranche 2", "Top-up Option Certificate · Tranche 2"],
  );
});

test("Founders Doc approves (no code, no signature), then the Director gets one email for the batch, then the holders", async () => {
  const s = signStore() as SignStore;
  const sent: Array<{ to: string; kind: string; link?: string; subject?: string; heading?: string }> = [];
  process.env.SIGN_HOOK_URL = "https://hooks.zapier.com/hooks/catch/0/test/";
  globalThis.fetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  const d = await PDFDocument.create();
  d.addPage([595, 842]);
  const bytes = await d.save();
  const approver = { name: "Founders Doc", email: "administrator@foundersdoc.com", role: "Approver" };
  const director = { name: "Alex Tan", email: "alex@example.com", role: "Director" };
  const docs = ["One", "Two"].map((h) => ({
    title: `Option Certificate – ${h}`,
    fileName: `${h}.pdf`,
    bytes,
    esopHolderId: null,
    esopTranche: null,
    signers: [approver, director, { name: `Holder ${h}`, email: `${h.toLowerCase()}@example.com`, role: "Option Holder" }],
    fields: [2, 3].map((position) => ({ position, kind: "signature" as const, page: 1, x: 0.1, y: 0.2 * position, w: 0.3, h: 0.05 })),
    order: { steps: [1, 2, 3], fill: [], approve: [[1, 2]] as Array<[number, number]> },
  }));
  await createSend(s, { docs, batch: true, message: null, createdBy: "test", origin: "http://localhost:3000", who: { ip: null, ua: null } });
  const link = (email: string) => sent.filter((x) => x.to === email && x.kind === "invite").pop()?.link?.split("/sign/")[1];

  /* only Founders Doc is emailed at first: one link for both certificates */
  assert.deepEqual([...new Set(sent.filter((x) => x.kind === "invite").map((x) => x.to))], ["administrator@foundersdoc.com"]);
  const t = link("administrator@foundersdoc.com")!;
  /* 0334: the greeting uses the whole name for Founders Doc, never "Founders, …" */
  assert.match(sent.find((x) => x.to === "administrator@foundersdoc.com" && x.kind === "invite")?.heading ?? "", /^Founders Doc, please review and approve/);
  assert.equal(await codeNeeded(s, t), false, "an approver who only approves needs no code");
  const v = await viewForToken(s, t, null);
  assert.equal(v?.approveOnly, true);
  assert.equal(v?.documents.length, 2);

  await submitSignature(s, { token: t, kind: "none", png: null, typed: null, origin: "http://localhost:3000", who: { ip: null, ua: null } });
  /* now the Director: one email with both */
  const dirMails = sent.filter((x) => x.to === "alex@example.com" && x.kind === "invite");
  assert.equal(dirMails.length, 1);
  assert.equal(sent.some((x) => x.to === "one@example.com" && x.kind === "invite"), false, "holders wait for the Director");
  const dv = await viewForToken(s, link("alex@example.com")!, null);
  assert.equal(dv?.documents.length, 2);
  assert.equal(dv?.approveOnly, false);

  /* the Director signs both at once: then every holder gets their own link at the same time */
  await submitSignature(s, { token: link("alex@example.com")!, kind: "type", png: null, typed: "Alex Tan", origin: "http://localhost:3000", who: { ip: null, ua: null } });
  assert.equal(sent.filter((x) => x.to === "one@example.com" && x.kind === "invite").length, 1);
  assert.equal(sent.filter((x) => x.to === "two@example.com" && x.kind === "invite").length, 1);
});

test("a daily reminder in a batch: one email for all the documents, and the single link keeps working for all of them", async () => {
  const s = signStore() as SignStore;
  const sent: Array<{ to: string; kind: string; link?: string; reminder?: boolean; documents?: string[] }> = [];
  process.env.SIGN_HOOK_URL = "https://hooks.zapier.com/hooks/catch/0/test/";
  globalThis.fetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  const d = await PDFDocument.create();
  d.addPage([595, 842]);
  const bytes = await d.save();
  const docs = ["One", "Two", "Three"].map((h) => ({
    title: `Certificate ${h}`,
    fileName: `${h}.pdf`,
    bytes,
    esopHolderId: null,
    esopTranche: null,
    signers: [
      { name: "Alex Tan", email: "alex@example.com", role: "Director" },
      { name: `Holder ${h}`, email: `${h.toLowerCase()}@example.com`, role: "Option Holder" },
    ],
    fields: [1, 2].map((position) => ({ position, kind: "signature" as const, page: 1, x: 0.1, y: 0.2 * position, w: 0.3, h: 0.05 })),
    remindDaily: true,
    controllers: ["admin@example.com"],
    slackChannel: "C0123ABCD45",
  }));
  await createSend(s, { docs, batch: true, message: null, createdBy: "test", origin: "http://localhost:3000", who: { ip: null, ua: null } });
  const now = Date.now;
  Date.now = () => now() + 21 * 3_600_000;
  try {
    const n = await remindDaily(s, "http://localhost:3000");
    assert.equal(n, 1, "one reminder for the Director, not three");
  } finally {
    Date.now = now;
  }
  const r = sent.filter((x) => x.to === "alex@example.com" && x.kind === "invite").pop()!;
  const v = await viewForToken(s, r.link!.split("/sign/")[1]!, null);
  assert.equal(v?.documents.length, 3, "the reminder's link still opens all three");
});
