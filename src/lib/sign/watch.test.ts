import { emptyStore } from "./test-guard";
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { signStore, type SignStore } from "./store";
import { createSend, signedPdf, submitSignature, viewForToken } from "./service";
import { sendCode, verifyCode } from "./code";
import { cleanChannel, sentTo, setWatchChannel, watchChannel } from "./watch";
import { codeSteps } from "./notify";
import { pdfLines } from "./pdfjs-node";

/* 0321 (Rachel, 30 Nov): Slack updates to a request's own channel, and the invite explains the 6-digit code. Sample names only. */

beforeEach(() => emptyStore());

const CH = "C0SAMPLE123";

async function setUp(slackChannel: string | null = CH) {
  const s = signStore() as SignStore;
  const sent: Array<{ to: string; kind: string; link?: string; html?: string; code?: string }> = [];
  const posted: Array<{ channel: string; text: string }> = [];
  process.env.SIGN_HOOK_URL = "https://hooks.zapier.com/hooks/catch/0/test/";
  globalThis.fetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  const log = console.log;
  console.log = (...a: unknown[]) => {
    const m = /^\[slack:(.+)\]$/.exec(String(a[0] ?? ""));
    if (m && m[1] !== "fd-sign") return void posted.push({ channel: m[1]!, text: String(a[1] ?? "") });
    log(...a);
  };
  const d = await PDFDocument.create();
  d.addPage([595, 842]);
  const r = await createSend(s, {
    docs: [
      {
        title: "SIMULATION Directors' Resolutions",
        fileName: "d.pdf",
        bytes: await d.save(),
        esopHolderId: null,
        esopTranche: null,
        signers: [
          { name: "Pat Ng", email: "pat@example.com", role: "Approver" },
          { name: "Alex Tan", email: "alex@example.com", role: "Director" },
        ],
        fields: [{ position: 2, kind: "signature" as const, page: 1, x: 0.1, y: 0.5, w: 0.3, h: 0.05 }],
        order: { steps: [1, 1], fill: [], approve: [[1, 2]] },
        slackChannel,
      },
    ],
    batch: false,
    message: null,
    createdBy: "test",
    origin: "http://localhost:3000",
    who: { ip: null, ua: null },
    owner: { id: "11111111-1111-4111-8111-111111111111", email: "owner@example.com", name: "Example Consulting", folderId: null },
  });
  const link = (email: string) => sent.filter((x) => x.to === email && x.kind === "invite").pop()?.link?.split("/sign/")[1];
  return { s, sent, posted, link, id: r.envelopeIds[0]!, restore: () => void (console.log = log) };
}

test("channel IDs: only a Slack channel ID is kept", () => {
  assert.equal(cleanChannel(" c0sample123 "), CH);
  assert.equal(cleanChannel(""), null);
  assert.equal(cleanChannel("#cloutkitchen"), "bad");
  assert.equal(cleanChannel("https://hooks.slack.com/x"), "bad");
});

test("Slack updates: opened, code, approved, signed and completed, in the request's own channel", async () => {
  const closed = globalThis.fetch;
  const { s, posted, link, id, restore } = await setUp();
  try {
    assert.equal(await watchChannel(s, id), CH);
    const who = { ip: "203.0.113.9", ua: "test" };
    const pat = link("pat@example.com")!;
    await viewForToken(s, pat, who);
    await viewForToken(s, pat, who); // straight away again: no second line
    await viewForToken(s, pat, null); // a page that doesn't count as a visit
    await submitSignature(s, { token: pat, kind: "none", png: null, typed: null, origin: "http://localhost:3000", who });
    const alex = link("alex@example.com")!;
    await viewForToken(s, alex, who);
    const c = await sendCode(s, alex, "http://localhost:3000", who);
    await verifyCode(s, alex, c.devCode!, who);
    await submitSignature(s, { token: alex, kind: "type", png: null, typed: "Alex Tan", origin: "http://localhost:3000", who });
    assert.ok(posted.every((p) => p.channel === CH), "all in the chosen channel");
    const lines = posted.map((p) => p.text);
    assert.deepEqual(
      lines.map((l) => l.split(" · ")[1]),
      ["👀 FD Sign", "👍 FD Sign", "👀 FD Sign", "🔐 FD Sign", "✍️ FD Sign", "📄 FD Sign"],
      lines.join("\n"),
    );
    assert.match(lines[0]!, /^🧪 \*SIMULATION\* · 👀 FD Sign · \*Pat Ng\* \(Approver, p\*\*\*@example\.com\) opened \*SIMULATION Directors' Resolutions\*/);
    assert.match(lines[1]!, /Pat Ng\* \(Approver, p\*\*\*@example\.com\) approved .* \(1 of 2 done\)/);
    assert.match(lines[3]!, /Alex Tan\* \(Director, a\*\*\*@example\.com\) confirmed their 6-digit code/);
    assert.match(lines[4]!, /Alex Tan\* \(Director, a\*\*\*@example\.com\) signed .* \(2 of 2 done\)/);
    assert.match(lines[5]!, /everyone has signed \(2\/2\)/);
    for (const l of lines) assert.ok(!/pat@|alex@|http|203\.0\.113|\d{6}/.test(l), `no full client emails, links, IPs or codes: ${l}`);
    /* the setting is not a signing step: not on the audit trail */
    const pages = await pdfLines((await signedPdf(s, id))!, 10);
    assert.ok(!pages.some((p) => /slack|C0SAMPLE/i.test(p.text)), "not on the audit trail page");
  } finally {
    restore();
    globalThis.fetch = closed;
    delete process.env.SIGN_HOOK_URL;
  }
});

test("0323: the line says where the link went: our own address in full, others masked", () => {
  assert.equal(sentTo("Hong.Lam@foundersdoc.com"), "hong.lam@foundersdoc.com");
  assert.equal(sentTo("justin@clouted.com"), "j***@clouted.com");
  assert.equal(sentTo("someone+lin@gmail.com"), "s***@gmail.com");
});

test("Slack updates: none without a channel, and they can be turned on later and off again", async () => {
  const closed = globalThis.fetch;
  const { s, posted, link, id, restore } = await setUp(null);
  try {
    const who = { ip: null, ua: null };
    await viewForToken(s, link("pat@example.com")!, who);
    assert.equal(posted.length, 0);
    await setWatchChannel(s, id, CH);
    await viewForToken(s, link("pat@example.com")!, who);
    assert.equal(posted.length, 1, "on: Pat opening it again is posted");
    assert.match(posted[0]!.text, /Pat Ng\* \(Approver, p\*\*\*@example\.com\) opened .* again/);
    await setWatchChannel(s, id, null);
    assert.equal(await watchChannel(s, id), null);
  } finally {
    restore();
    globalThis.fetch = closed;
    delete process.env.SIGN_HOOK_URL;
  }
});

test("the invite explains the 6-digit code to people who sign, not to people who only approve", async () => {
  const closed = globalThis.fetch;
  const { s, sent, link, restore } = await setUp();
  try {
    await submitSignature(s, { token: link("pat@example.com")!, kind: "none", png: null, typed: null, origin: "http://localhost:3000", who: { ip: null, ua: null } });
    const inv = (to: string) => String(sent.find((x) => x.to === to && x.kind === "invite")?.html ?? "");
    assert.ok(inv("alex@example.com").includes("Email me a code"), "the signer is told about the code, with the page's button words");
    assert.ok(inv("alex@example.com").includes("a quick check that it&#39;s you"));
    assert.ok(!inv("pat@example.com").includes("Email me a code"), "an approver needs no code, so no steps");
    assert.match(codeSteps("whatsapp"), /Send me a code by WhatsApp/);
    assert.match(codeSteps("email", "complete"), /then fill in your part/);
  } finally {
    restore();
    globalThis.fetch = closed;
    delete process.env.SIGN_HOOK_URL;
  }
});
