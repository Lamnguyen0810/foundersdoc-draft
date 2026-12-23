import { test } from "node:test";
import assert from "node:assert/strict";
import { SITE_SENDER, checkSender, outboxRights, parseEmails, previewBanner, sendReady, senderOf, subjectTag } from "./sender";
import { agmEmail } from "./agm-method";

const form = { id: "harbour", brand: "Harbour Corporate Services", tag: "HCS", fromAddress: "Docs@Harbour.example", cc: "team@harbour.example", previewTo: "boss@harbour.example", approvers: "boss@harbour.example" };

test("a profile from the form is checked and tidied", () => {
  const r = checkSender(form);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.sender.fromAddress, "docs@harbour.example");
  assert.equal(r.sender.badge, "HCS COSEC");
  assert.equal(r.sender.signOff, "Harbour Corporate Services");
  assert.deepEqual(r.sender.cc, ["team@harbour.example"]);
  assert.equal(r.sender.mail, null);
  assert.ok(!checkSender({ ...form, id: "Bad Name" }).ok);
  assert.ok(!checkSender({ ...form, previewTo: "" }).ok);
  assert.ok(!checkSender({ ...form, logoUrl: "http://x.example/a.png" }).ok);
  assert.ok(!checkSender({ ...form, cc: "not-an-email" }).ok);
  assert.ok(!checkSender({ ...form, approvers: Array.from({ length: 11 }, (_, i) => `a${i}@x.example`) }).ok);
});

test("addresses, subject tag and which profile a client uses", () => {
  assert.deepEqual(parseEmails("A@x.example; b@y.example, a@x.example", 6), ["a@x.example", "b@y.example"]);
  assert.equal(parseEmails("a@x.example, nope", 6), null);
  assert.equal(subjectTag({ tag: "HCS", brand: "Harbour" }, "Kestrel"), "HCS x Kestrel Cosec");
  assert.equal(subjectTag({ tag: "HCS", brand: "Harbour" }, ""), "Harbour Cosec");
  const h = checkSender(form);
  assert.ok(h.ok);
  if (!h.ok) return;
  assert.equal(senderOf([SITE_SENDER, h.sender], "harbour").id, "harbour");
  assert.equal(senderOf([SITE_SENDER, h.sender], "gone").id, SITE_SENDER.id);
  assert.equal(senderOf([], undefined).id, SITE_SENDER.id);
});

test("the email is the profile's: name, tag, badge, sign-off; nothing of another firm", () => {
  const h = checkSender({ ...form, website: "https://harbour.example" });
  assert.ok(h.ok);
  if (!h.ok) return;
  const e = agmEmail({ name: "Kestrel Trading Pte. Ltd.", uen: "202600001X", data: { shortName: "Kestrel" } }, "2026-06-30", ["physical"], "https://x.example/cosec/agm/abc", h.sender);
  assert.equal(e.subject, "HCS x Kestrel Cosec: How will the AGM be held? | FYE 30 June 2026");
  assert.match(e.html, /HCS COSEC/);
  assert.match(e.html, /Harbour Corporate Services/);
  assert.match(e.html, /harbour\.example/);
  assert.doesNotMatch(e.html + e.text, /Founders Doc|foundersdoc|FD COSEC/);
  assert.match(e.text, /Kind regards,\nHarbour Corporate Services/);
});

test("sending needs the server set up, a connected mailbox and approvers", () => {
  const s = { ...SITE_SENDER, approvers: ["boss@x.example"], mail: { provider: "microsoft" as const, address: SITE_SENDER.fromAddress, connectedAt: "2026-12-23" } };
  assert.deepEqual(sendReady(s, true), { ok: true });
  assert.ok(!sendReady(s, false).ok);
  assert.ok(!sendReady({ ...s, mail: null }, true).ok);
  assert.ok(!sendReady({ ...s, approvers: [] }, true).ok);
  assert.ok(!sendReady({ ...s, mail: { ...s.mail, error: "Expired." } }, true).ok);
});

test("who may approve or cancel a send", () => {
  const s = { approvers: ["boss@x.example"] };
  const item = { status: "pending" as const, requestedBy: "staff@x.example" };
  assert.deepEqual(outboxRights(item, s, "boss@x.example"), { approve: true, cancel: true });
  assert.deepEqual(outboxRights(item, s, "STAFF@x.example"), { approve: false, cancel: true });
  assert.deepEqual(outboxRights(item, s, "other@x.example"), { approve: false, cancel: false });
  assert.deepEqual(outboxRights({ ...item, status: "sent" }, s, "boss@x.example"), { approve: false, cancel: false });
  const b = previewBanner({ to: ["c@client.example"], requestedBy: "staff@x.example", approveUrl: "https://x.example/cosec/k/generate#agm" });
  assert.match(b.html, /For approval: not sent to the client yet/);
  assert.match(b.text, /c@client\.example/);
});
