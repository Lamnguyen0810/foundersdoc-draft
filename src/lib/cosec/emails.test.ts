import { test } from "node:test";
import assert from "node:assert/strict";
import { DEMO_COSEC } from "./demo";
import { FILE_PATH, addDocuments, removeEmailDocuments, setClientEmails, setEsopCard, updateDocument } from "./edit";
import { FOLDER_ORDER, byThread, classifyEmail, dateInName, documentFromFile, documentsFrom, families, familyOf, folderOf, isDocumentFile, latestBizfile, matchesBlocked, safeFileName, statusOf, teamDocuments, threadSubject, type CosecEmail } from "./emails";
import { checkCompany } from "./validate";

/* Made-up people and addresses only. */
const FD = { name: "FD Cosec", email: "cosec@foundersdoc.com" };
const CLIENT = { name: "Sample Founder", email: "founder@client.example" };
const BLOCKED = ["provider@blocked.example", "blocked person"];
const mail = (x: Partial<CosecEmail>): CosecEmail => ({ id: "11111111-1111-4111-8111-111111111111", messageId: "<m1@x>", sentAt: "2026-12-01T03:00:00.000Z", subject: "AGM 2026", from: FD, to: [CLIENT], cc: [], body: "Dear Sample Founder", attachments: [], visibility: "team", ...x });

test("emails: only Founders Doc and the client on it → shown to the client", () => {
  assert.deepEqual(classifyEmail(mail({}), ["@client.example"], BLOCKED), { action: "keep", visibility: "client" });
  assert.deepEqual(classifyEmail(mail({ from: CLIENT, to: [FD] }), ["founder@client.example"], BLOCKED), { action: "keep", visibility: "client" });
});

test("emails: a blocked party's own email is refused, whatever else is on it", () => {
  const v = classifyEmail(mail({ from: { name: "Any Name", email: "Provider@Blocked.example" } }), ["@client.example"], BLOCKED);
  assert.equal(v.action, "refuse");
  assert.equal(classifyEmail(mail({ from: { name: "Blocked Person", email: "other@else.example" } }), ["@client.example"], BLOCKED).action, "refuse");
});

test("emails: a blocked party copied, addressed or quoted → team only and locked", () => {
  for (const e of [mail({ cc: [{ email: "provider@blocked.example" }] }), mail({ to: [CLIENT, { name: "Blocked Person", email: "x@y.example" }] }), mail({ body: "On 1 Dec, provider@blocked.example wrote:\n> see attached" }), mail({ subject: "FW: note from Blocked Person" })]) {
    const v = classifyEmail(e, ["@client.example"], BLOCKED);
    assert.deepEqual([v.action, v.action === "keep" && v.visibility, v.action === "keep" && v.locked], ["keep", "team", true]);
  }
});

test("emails: someone outside on it, addresses not set, or not with the client → team only (not locked)", () => {
  const outside = classifyEmail(mail({ cc: [{ email: "auditor@firm.example" }] }), ["@client.example"], BLOCKED);
  assert.deepEqual([outside.action, outside.action === "keep" && outside.visibility, outside.action === "keep" && outside.locked], ["keep", "team", undefined]);
  assert.match(outside.action === "keep" ? (outside.reason ?? "") : "", /auditor@firm\.example/);
  const unset = classifyEmail(mail({}), [], BLOCKED);
  assert.equal(unset.action === "keep" && unset.visibility, "team");
  const internal = classifyEmail(mail({ to: [{ email: "legal@foundersdoc.com" }] }), ["@client.example"], BLOCKED);
  assert.equal(internal.action === "keep" && internal.visibility, "team");
  /* A look-alike domain is not the client, and not Founders Doc. */
  assert.equal((classifyEmail(mail({ to: [{ email: "founder@client.example.evil.example" }] }), ["@client.example"], BLOCKED) as { visibility: string }).visibility, "team");
  assert.equal((classifyEmail(mail({ from: { email: "x@notfoundersdoc.com" } }), ["@client.example"], BLOCKED) as { visibility: string }).visibility, "team");
});

test("emails: blocked patterns shorter than 3 letters are ignored; matching ignores case", () => {
  assert.equal(matchesBlocked("Hello there", ["", "he"]), null);
  assert.equal(matchesBlocked("From PROVIDER@blocked.EXAMPLE", BLOCKED), "provider@blocked.example");
});

test("emails: threads are grouped by subject without RE:/FW:, newest first", () => {
  assert.equal(threadSubject("RE: FW: Fwd:  AGM 2026 "), "AGM 2026");
  assert.equal(threadSubject(""), "(no subject)");
  const t = byThread([mail({ id: "a", subject: "AGM 2026", sentAt: "2026-11-01T00:00:00Z" }), mail({ id: "b", subject: "RE: agm 2026", sentAt: "2026-11-03T00:00:00Z" }), mail({ id: "c", subject: "Bizfile", sentAt: "2026-11-02T00:00:00Z" })]);
  assert.deepEqual(t.map((x) => [x.subject, x.emails.map((e) => e.id)]), [["AGM 2026", ["b", "a"]], ["Bizfile", ["c"]]]);
});

test("attachments: signature logos and invites are not documents; PDFs and Office files are", () => {
  assert.equal(isDocumentFile({ name: "image001.png", size: 9_000, type: "image/png" }), false);
  assert.equal(isDocumentFile({ name: "logo.png", size: 90_000, type: "image/png", inline: true }), false);
  assert.equal(isDocumentFile({ name: "invite.ics", size: 2_000, type: "text/calendar" }), false);
  assert.equal(isDocumentFile({ name: "page.html", size: 2_000, type: "text/html" }), false);
  assert.equal(isDocumentFile({ name: "Bizfile.PDF", size: 120_000, type: "application/pdf" }), true);
  assert.equal(isDocumentFile({ name: "scan.jpg", size: 400_000, type: "image/jpeg" }), true);
});

test("documents: folder, draft or signed, the date in the name, and the family across versions", () => {
  assert.equal(folderOf("ACRA Business Profile.pdf"), "Bizfile");
  assert.equal(folderOf("Register_of_Members.pdf"), "Registers");
  assert.equal(folderOf("scan0001.pdf", "RE: AGM 2026 documents"), "AGM");
  assert.equal(folderOf("scan0001.pdf", "Hello"), "Other");
  assert.equal(statusOf("DRIW - Allotment (Signed).pdf"), "signed");
  assert.equal(statusOf("DRIW - Allotment v2 draft.docx"), "draft");
  assert.equal(statusOf("DRIW - Allotment.pdf"), undefined);
  assert.equal(dateInName("Bizfile as at 23 Sep 2026.pdf"), "2026-09-23");
  assert.equal(dateInName("Bizfile_2026-09-23.pdf"), "2026-09-23");
  assert.equal(dateInName("Bizfile.pdf"), undefined);
  assert.equal(familyOf("DRIW - Allotment v2 draft.docx"), familyOf("DRIW - Allotment (Signed).pdf"));
  assert.equal(familyOf("Bizfile as at 23 Sep 2026.pdf"), familyOf("Bizfile_as_at_1_Mar_2025.pdf"));
  assert.notEqual(familyOf("Register of Members.pdf"), familyOf("Register of Directors.pdf"));
});

test("versions: the latest Bizfile on top with the date it speaks to; a signed copy beats the same day's draft", () => {
  const e = mail({ visibility: "client" });
  const docs = [
    ...documentsFrom({ ...e, sentAt: "2025-03-02T02:00:00Z" }, [{ name: "Bizfile as at 1 Mar 2025.pdf", size: 1, type: "application/pdf", path: "p1" }]),
    ...documentsFrom({ ...e, sentAt: "2026-09-24T02:00:00Z" }, [{ name: "Bizfile as at 23 Sep 2026.pdf", size: 1, type: "application/pdf", path: "p2" }]),
    ...documentsFrom(e, [{ name: "AGM Minutes draft.docx", size: 1, type: "x", path: "p3" }, { name: "AGM Minutes signed.pdf", size: 1, type: "x", path: "p4" }]),
  ];
  const f = families(docs);
  assert.deepEqual(f.map((x) => [x.folder, x.latest.d.path, x.earlier.map((y) => y.d.path)]), [["Bizfile", "p2", ["p1"]], ["AGM", "p4", ["p3"]]]);
  assert.deepEqual([latestBizfile(docs)?.date, docs[1].received], ["2026-09-23", "2026-09-24"]);
  assert.equal(docs[0].teamOnly, undefined);
});

test("the client's file never holds a team-only document; the team's list is worked out from the emails", () => {
  const team = mail({ id: "22222222-2222-4222-8222-222222222222", visibility: "team", attachments: [{ name: "Draft SHA.docx", size: 1, type: "x", path: "sample/22222222-2222-4222-8222-222222222222/1-Draft SHA.docx" }, { name: "lost.pdf", size: 1, type: "x" }] });
  const forTeam = teamDocuments([team, mail({ visibility: "client", attachments: [{ name: "a.pdf", size: 1, type: "x", path: "sample/11111111-1111-4111-8111-111111111111/1-a.pdf" }] })]);
  assert.deepEqual(forTeam.map((d) => [d.title, d.teamOnly]), [["Draft SHA", true]]);
  const before = (DEMO_COSEC.data.documents ?? []).length;
  assert.equal((addDocuments(DEMO_COSEC, forTeam).data.documents ?? []).length, before);

  /* Shown to the client: on the file once (not twice); back to the team: off the file again. */
  const shown = documentsFrom({ ...team, visibility: "client" }, team.attachments.filter((a) => a.path));
  const on = addDocuments(addDocuments(DEMO_COSEC, shown), shown);
  assert.equal((on.data.documents ?? []).length, before + 1);
  const saved = (on.data.documents ?? [])[before];
  assert.deepEqual([saved.emailId, saved.path, saved.status, "teamOnly" in saved], [team.id, team.attachments[0].path, "draft", false]);
  assert.equal((removeEmailDocuments(on, team.id).data.documents ?? []).length, before);
  /* Editing its name keeps where the file is and the email it came with. */
  const edited = (updateDocument(on, before, { ...saved, title: "Shareholders' agreement (draft)" }).data.documents ?? [])[before];
  assert.deepEqual([edited.title, edited.path, edited.emailId, edited.family], ["Shareholders' agreement (draft)", saved.path, team.id, saved.family]);
});

test("uploaded files: a safe place in storage, and a bad path is refused", () => {
  const name = safeFileName("Régistre (final)/..\\x?.pdf");
  const path = `sample/33333333-3333-4333-8333-333333333333/1-${name}`;
  assert.match(path, FILE_PATH);
  assert.doesNotMatch("sample/../other/1-a.pdf", FILE_PATH);
  assert.doesNotMatch("sample/33333333-3333-4333-8333-333333333333/1-a/b.pdf", FILE_PATH);
  const d = documentFromFile("Register of Members 2026-12-01.pdf", path, "2026-12-11");
  assert.deepEqual([d.folder, d.date, d.received, d.path], ["Registers", "2026-12-01", "2026-12-11", path]);
  assert.throws(() => addDocuments(DEMO_COSEC, [{ ...d, path: "https://elsewhere.example/a.pdf" }]), /storage/);
});

test("settings: the client's addresses are checked; the ESOP card is a switch", () => {
  assert.deepEqual(setClientEmails(DEMO_COSEC, [" @Client.example ", "founder@gmail.com", "@client.example", ""]).data.clientEmails, ["@client.example", "founder@gmail.com"]);
  assert.throws(() => setClientEmails(DEMO_COSEC, ["@gmail.com"]), /full address/);
  assert.throws(() => setClientEmails(DEMO_COSEC, ["foundersdoc.com"]), /Founders Doc/);
  assert.throws(() => setClientEmails(DEMO_COSEC, ["not an address"]), /not an email address/);
  assert.equal(setClientEmails(DEMO_COSEC, []).data.clientEmails, undefined);
  assert.equal(setEsopCard(DEMO_COSEC, true).data.esopCard, true);
  assert.equal(setEsopCard(setEsopCard(DEMO_COSEC, true), false).data.esopCard, undefined);
});

test("a file with many documents still saves", () => {
  const e = mail({ visibility: "client" });
  const docs = Array.from({ length: 600 }, (_, i) => documentsFrom(e, [{ name: `Resolution ${i} signed.pdf`, size: 1, type: "x", path: `sample/11111111-1111-4111-8111-111111111111/${(i % 40) + 1}-Resolution ${i} signed.pdf` }])[0]);
  assert.equal(checkCompany({ ...DEMO_COSEC, data: { ...DEMO_COSEC.data, documents: docs } }).ok, true);
});

test("more from Founders Doc: shown unless switched off; FD ESOP is not repeated beside the ESOP card", async () => {
  const { PROMOS, promosFor } = await import("./promo");
  const { setPromos } = await import("./edit");
  assert.deepEqual(promosFor(DEMO_COSEC).map((p) => p.key), ["sign", "esop", "ai", "consult"]);
  assert.deepEqual(promosFor(setEsopCard(DEMO_COSEC, true)).map((p) => p.key), ["sign", "ai", "consult"]);
  const off = setPromos(DEMO_COSEC, false);
  assert.deepEqual([off.data.promos, promosFor(off).length], [false, 0]);
  assert.equal("promos" in setPromos(off, true).data, false);
  /* Every link is to one of our own pages, and nothing quotes a price or says "free". */
  for (const p of PROMOS) {
    assert.match(p.href, /^\/[a-z-]+$/);
    assert.doesNotMatch(`${p.line} ${p.cta}`, /\$|free|price|discount|%/i);
  }
});

test("Founders Doc's own Slack channel addresses are not a third party, and are not kept", async () => {
  const { withoutChannels, isFdChannel } = await import("./emails");
  const cc = [{ email: "team-channel-abc123@foundersdoc.slack.com" }, { email: "client-channel-xyz789@fdclientworkspace.slack.com" }, { email: "two@client.example" }];
  assert.deepEqual(classifyEmail(mail({ cc }), ["@client.example"], BLOCKED), { action: "keep", visibility: "client" });
  assert.deepEqual(withoutChannels(cc).map((p) => p.email), ["two@client.example"]);
  /* Somebody else's Slack is still an outsider. */
  assert.equal(isFdChannel("x@otherfirm.slack.com"), false);
  assert.equal((classifyEmail(mail({ cc: [{ email: "x@otherfirm.slack.com" }] }), ["@client.example"], BLOCKED) as { visibility: string }).visibility, "team");
});

test("check again: emails already added are sorted by today's rules; choices made by hand and locks are kept", async () => {
  const { resort, BY_HAND } = await import("./emails");
  const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
  const list = [
    /* added before the client's addresses were set */
    mail({ id: id(1), reason: "The client's email addresses are not set yet (Settings)." }),
    /* a Slack channel in Cc kept it with the team */
    mail({ id: id(2), cc: [{ email: "team-channel-abc123@foundersdoc.slack.com" }], reason: "Someone outside…" }),
    /* an auditor is on it: still team only, nothing to change but the reason */
    mail({ id: id(3), cc: [{ email: "auditor@firm.example" }], reason: "old" }),
    /* kept for the team by hand: left alone although the rules would show it */
    mail({ id: id(4), reason: BY_HAND.team }),
    /* shown by hand although an outsider is on it: left alone */
    mail({ id: id(5), visibility: "client", cc: [{ email: "auditor@firm.example" }], reason: BY_HAND.client }),
    /* locked earlier: stays locked even if the list no longer names the party */
    mail({ id: id(6), locked: true, reason: "A blocked party is on this email or quoted in it: team only, always." }),
    /* shown to the client, and now it turns out a blocked party is quoted */
    mail({ id: id(7), visibility: "client", body: "> provider@blocked.example wrote" }),
    /* the sender is blocked now */
    mail({ id: id(8), from: { email: "provider@blocked.example" } }),
    /* already right */
    mail({ id: id(9), visibility: "client" }),
  ];
  const plan = Object.fromEntries(resort(list, ["@client.example"], BLOCKED).map((s) => [s.id, s]));
  assert.deepEqual(Object.keys(plan).sort(), [id(1), id(2), id(3), id(7), id(8)]);
  assert.deepEqual([plan[id(1)].action, (plan[id(1)] as { visibility: string }).visibility, (plan[id(1)] as { reason?: string }).reason], ["set", "client", undefined]);
  const two = plan[id(2)] as { visibility: string; cc: unknown[] };
  assert.deepEqual([two.visibility, two.cc.length], ["client", 0]);
  assert.equal((plan[id(3)] as { visibility: string }).visibility, "team");
  const seven = plan[id(7)] as { visibility: string; locked: boolean };
  assert.deepEqual([seven.visibility, seven.locked], ["team", true]);
  assert.equal(plan[id(8)].action, "remove");
  /* Nothing to do the second time. */
  assert.deepEqual(resort([mail({ id: id(9), visibility: "client" })], ["@client.example"], BLOCKED), []);
});

test("dates in file names the way Founders Doc writes them: day first, no spaces", () => {
  assert.equal(dateInName("2. Bizfile as at 230926.pdf", "2026-09-24"), "2026-09-23");
  assert.equal(dateInName("1. Bizfile as at 131125.pdf", "2025-11-13"), "2025-11-13");
  assert.equal(dateInName("Bizfile 23.09.2026.pdf"), "2026-09-23");
  assert.equal(dateInName("Bizfile_23092026.pdf"), "2026-09-23");
  assert.equal(dateInName("Bizfile_20260923.pdf"), "2026-09-23");
  assert.equal(dateInName("AGM minutes 23-09-26.pdf", "2026-10-01"), "2026-09-23");
  /* A number that could be read two ways: day first, unless that would be after the day it was received. */
  assert.equal(dateInName("Bizfile 251113.pdf", "2025-11-14"), "2025-11-13");
  assert.equal(dateInName("Bizfile 110126.pdf", "2026-02-01"), "2026-01-11");
  /* Not dates: left alone, so the day it was received is used. */
  assert.equal(dateInName("Invoice 123456.pdf", "2026-12-11"), undefined);
  assert.equal(dateInName("Form 310299.pdf", "2026-12-11"), undefined);
  assert.equal(dateInName("Bizfile 311226.pdf", "2026-12-11"), undefined);
  assert.equal(dateInName("Scan 2.pdf"), undefined);
  const [d] = documentsFrom(mail({ visibility: "client", sentAt: "2026-09-24T02:00:00Z" }), [{ name: "2. Bizfile as at 230926.pdf", size: 1, type: "application/pdf", path: "p" }]);
  assert.deepEqual([d.folder, d.date, d.received], ["Bizfile", "2026-09-23", "2026-09-24"]);
});

test("a company has one Bizfile: every copy is a version of it, whatever it was named", () => {
  const docs = [
    { title: "Clout Sample I Bizfile", folder: "Bizfile", date: "2025-11-13", family: "clout sample i bizfile", path: "a" },
    { title: "Bizfile (as at 23 Sep 2026)", folder: "Bizfile", date: "2026-09-23" },
    { title: "2. Bizfile as at 230926", folder: "Bizfile", date: "2026-09-23", family: "bizfile", path: "b" },
    { title: "Register of Members", folder: "Registers", date: "2026-01-01" },
    { title: "Register of Directors", folder: "Registers", date: "2026-01-01" },
  ];
  const f = families(docs);
  assert.deepEqual(f.map((x) => [x.folder, x.latest.d.title, x.earlier.map((y) => y.d.title)]), [
    ["Bizfile", "2. Bizfile as at 230926", ["Bizfile (as at 23 Sep 2026)", "Clout Sample I Bizfile"]],
    ["Registers", "Register of Directors", []],
    ["Registers", "Register of Members", []],
  ]);
  assert.equal(latestBizfile(docs)?.date, "2026-09-23");
});

test("folders: sorted by what the document is, never by a word in the company's own name", () => {
  const co = "Sample ESOP SPV I Pte. Ltd.";
  /* The files from the first real import, with a made-up company name. */
  assert.equal(folderOf("Sample ESOP SPV I Incorporation.pdf", "", co), "Incorporation");
  assert.equal(folderOf("Sample ESOP SPV I AGM 2026 signed.pdf", "", co), "AGM");
  assert.equal(folderOf("Sample ESOP SPV I FS 30 June 2026 signed.pdf", "", co), "Financial statements");
  assert.equal(folderOf("Sample ESOP SPV I Tax 2027 signed.pdf", "", co), "Tax");
  assert.equal(folderOf("Sample ESOP SPV I board paper.pdf", "", co), "Other");
  assert.equal(folderOf("Sample Kitchen I Constitution.pdf", "", co), "Incorporation");
  assert.equal(folderOf("Name Application.pdf", "", co), "Incorporation");
  assert.equal(folderOf("Name application Receipt.pdf", "", co), "Incorporation");
  assert.equal(folderOf("Name application Acknowledgement.pdf", "", co), "Incorporation");
  assert.equal(folderOf("Sample Kitchen I Bizfile.pdf", "", co), "Bizfile");
  /* A receipt is not billing; an invoice is. */
  assert.equal(folderOf("Transaction Receipt.pdf", "", co), "Other");
  assert.equal(folderOf("Invoice 2026-0001.pdf", "", co), "Billing");
  /* The subject line is used when the file name says nothing, with the company's name ignored there too. */
  assert.equal(folderOf("scan0001.pdf", "RE: FD x Sample ESOP SPV I | Management Accounts", co), "Financial statements");
  assert.equal(folderOf("scan0001.pdf", "RE: FD x Sample ESOP SPV I", co), "Other");
  /* A real option-plan document still goes to ESOP, also for a company with ESOP in its name. */
  assert.equal(folderOf("Letter of Grant - options.pdf", "", co), "ESOP");
  assert.equal(folderOf("ESOP rules.pdf", "", "Other Trading Pte. Ltd."), "ESOP");
  /* Without a company name it works as before. */
  assert.equal(folderOf("ACRA Business Profile.pdf"), "Bizfile");
  assert.equal(FOLDER_ORDER.indexOf("Incorporation"), 2);
  const [d] = documentsFrom(mail({ visibility: "client" }), [{ name: "Sample ESOP SPV I Incorporation.pdf", size: 1, type: "application/pdf", path: "p" }], co);
  assert.equal(d.folder, "Incorporation");
  assert.equal(documentFromFile("Sample ESOP SPV I Constitution.pdf", "sample/33333333-3333-4333-8333-333333333333/1-x.pdf", "2026-12-11", co).folder, "Incorporation");
});

test("0436: an email copied to Founders Doc's Microsoft group is still between Founders Doc and the client", () => {
  const v = classifyEmail(
    { from: { email: "legal@foundersdoc.com" }, to: [{ email: "founder@client.example" }], cc: [{ email: "FDAdminTeam@NETORGFT8080607.onmicrosoft.com" }, { email: "fd.cosec@foundersdoc.com" }], subject: "Renewal", body: "Thank you." },
    ["founder@client.example"],
    [],
  );
  assert.deepEqual(v, { action: "keep", visibility: "client" });
});
