import { test } from "node:test";
import assert from "node:assert/strict";
import { COSEC_ACCESS_PAGES, COSEC_ACCESS_STEPS, COSEC_CODE_MINUTES, COSEC_GO, COSEC_HERO, cosecAccessEmail, cosecCodeEmail, cosecSection, cosecTag } from "./access-email";
import { addRequest, setShortName } from "./edit";
import { memberChange } from "./member";
import { ownData } from "./start";
import { checkCompany } from "./validate";
import type { CosecCompany } from "./types";

const TODAY = "2026-12-14";
const base: CosecCompany = { slug: "sample-co", name: "Sample Holdings Pte. Ltd.", fye: "06-30", data: { invoices: [{ number: "INV-1" }] } } as unknown as CosecCompany;

test("access email: the subject uses the short name; the registered name is inside", () => {
  assert.equal(cosecTag("Sample"), "FD x Sample Cosec");
  assert.equal(cosecTag(" "), "Founders Doc Cosec");
  const m = cosecAccessEmail({ company: "Sample Holdings Pte. Ltd.", shortName: "Sample", email: "jane.tan@client.example" });
  assert.equal(m.subject, "FD x Sample Cosec: Your Dashboard Access");
  assert.match(m.html, /Sample Holdings Pte\. Ltd\. It brings/);
  assert.doesNotMatch(m.html, /Ltd\.\./, "no doubled full stop after Pte. Ltd.");
  assert.match(cosecAccessEmail({ company: "Sample LLP", email: "a@b.example" }).text, /for Sample LLP\. It brings/);
});

test("access email: it signs nobody in; the button opens the sign-in page with the email filled in", () => {
  const m = cosecAccessEmail({ company: "Sample Pte. Ltd.", email: "jane.tan+x@client.example", origin: "https://example.test" });
  assert.match(m.html, /href="https:\/\/example\.test\/fd-cosec\/clients-access\?email=jane\.tan%2Bx%40client\.example"/);
  assert.match(m.html, /href="https:\/\/example\.test\/fd-cosec\/clients-access\?email=jane\.tan%2Bx%40client\.example&amp;go=documents"/, "a tile opens its own page after sign-in");
  assert.match(m.html, /href="https:\/\/example\.test\/fd-cosec\/clients-access"/, "the plain address for next time");
  assert.doesNotMatch(m.html + m.text, /token|otp|magic/i, "no sign-in link or code in the invitation");
});

test("access email: the steps, the pages and the notes are all there, in the HTML and in the plain text", () => {
  const m = cosecAccessEmail({ company: "Sample Pte. Ltd.", email: "a@b.example", name: "Jane" });
  assert.match(m.html, /Dear Jane,/);
  assert.match(cosecAccessEmail({ company: "Sample Pte. Ltd.", email: "a@b.example" }).html, /Dear Client,/);
  assert.equal(COSEC_ACCESS_STEPS.length, 3);
  assert.match(m.html, /About one minute\. No password is needed\./);
  assert.match(m.text, /follow steps 2 and 3/);
  for (const [t] of COSEC_ACCESS_STEPS) assert.ok(m.html.includes(t.replace(/"/g, "&quot;")), t);
  for (const [t, d] of COSEC_ACCESS_PAGES) {
    assert.ok(m.html.includes(t) && m.text.includes(`- ${t}: ${d}`), t);
    assert.ok(d.length <= 110 && /\.$/.test(d), `one short line: ${t}`);
  }
  for (const s of ["LOG IN, IN THREE STEPS", "INSIDE YOUR DASHBOARD", "GOOD TO KNOW"]) assert.ok(m.html.includes(s) && m.text.includes(s), s);
  assert.match(m.text, new RegExp(`expires after ${COSEC_CODE_MINUTES} minutes`));
  assert.match(m.html, /Kind regards,/);
  assert.doesNotMatch(m.html, /text-transform/, "headings are typed in capitals: Outlook ignores text-transform");
  assert.doesNotMatch(m.html + m.text, /undefined|null|\{\{/);
});

test("access email: a picture on top, the button as step 1, tiles that are links, and nothing in a loose coloured box", () => {
  const m = cosecAccessEmail({ company: "Sample Pte. Ltd.", email: "a@b.example" });
  assert.ok(m.html.startsWith("<!DOCTYPE html>") && m.html.includes(`src="${COSEC_HERO}"`), "the picture on top");
  assert.equal(cosecAccessEmail({ company: "S", email: "a@b.example", heroSrc: "cid:hero" }).html.includes('src="cid:hero"'), true, "or carried inside a draft sent by hand");
  assert.equal(m.html.split(">Open the dashboard &rarr;</a>").length - 1, 2, "the button at step 1, and once more at the end");
  /* 0389: the button keeps its own width, with the room around its words on the cell and a lifted lower edge */
  const cell = m.html.slice(m.html.lastIndexOf("<table", m.html.indexOf(">Open the dashboard &rarr;</a>")), m.html.indexOf(">Open the dashboard &rarr;</a>"));
  assert.doesNotMatch(cell, /width="100%"|width:100%|display:block/, "not a bar across the email");
  assert.match(cell, /<td [^>]*style="[^"]*border-bottom:3px solid #c99a2c;[^"]*padding:13px 30px 12px 30px;/, "padded on the cell, where classic Outlook keeps it");
  assert.equal((m.html.match(/<v:roundrect /g) ?? []).length, 2, "classic Outlook draws its own rounded button, once per button");
  const at = (x: string) => m.html.indexOf(x);
  assert.ok(at("Open the sign-in page") < at(">Open the dashboard &rarr;</a>") && at(">Open the dashboard &rarr;</a>") < at("Ask for your code") && at("Ask for your code") < at("Enter the 6 digits"), "the button is step 1 itself, before steps 2 and 3");
  assert.ok(at("Enter the 6 digits") < at("INSIDE YOUR DASHBOARD") && at("INSIDE YOUR DASHBOARD") < at("GOOD TO KNOW"));
  assert.equal((m.html.match(/<img /g) ?? []).length, 6, "logo, picture, three numbered discs, website button");
  for (const img of m.html.match(/<img [^>]*>/g) ?? []) assert.match(img, / alt="[^"]+"/, "every picture says what it is when pictures are off");
  assert.deepEqual(COSEC_GO, ["deadlines", "people", "registers", "documents", "emails", "requests", "billing"]);
  for (const [t, , go] of COSEC_ACCESS_PAGES) assert.ok(m.html.includes(`${go ? `&amp;go=${go}` : "a%40b.example"}" style="color:#161616;text-decoration:none;">${t}&nbsp;`), `the ${t} tile is a link`);
  assert.doesNotMatch(m.html, /<col[ >]|table-layout:fixed/, "tile widths are on the cells: some mail apps drop an empty <col> and the columns slip");
  assert.equal((m.html.match(/class="t" width="49%"/g) ?? []).length, COSEC_ACCESS_PAGES.length, "every tile has its width on it");
  assert.doesNotMatch(m.html, /#fff8e1|#fdf3d8/i, "no yellow note box");
  assert.match(m.html, /Confidentiality notice:/);
  const withNotes = cosecAccessEmail({ company: "Sample Pte. Ltd.", email: "a@b.example", after: cosecSection("Notes for your review", [["Status", "Draft"]]) });
  assert.ok(withNotes.html.indexOf("NOTES FOR YOUR REVIEW") > withNotes.html.indexOf("Kind regards,"), "review notes come after the sign-off");
  assert.doesNotMatch(m.html, /NOTES FOR YOUR REVIEW/, "and are never in a client's email");
});

test("access email: words are escaped", () => {
  const m = cosecAccessEmail({ company: 'A <b>&</b> "Co" Pte. Ltd.', email: "a@b.example", name: "<i>x</i>" });
  assert.doesNotMatch(m.html, /<b>&<\/b>|<i>x<\/i>/);
  assert.match(m.html, /A &lt;b&gt;&amp;&lt;\/b&gt; &quot;Co&quot; Pte\. Ltd\./);
});

test("code email: the code is in the subject and the body, and it says how long it lasts", () => {
  const m = cosecCodeEmail({ company: "Sample Pte. Ltd.", shortName: "Sample", code: "482913" });
  assert.equal(m.subject, "FD x Sample Cosec: Your Sign-in Code 482913");
  assert.match(m.html, />482913</);
  assert.match(m.text, /^Your sign-in code: 482913/);
  assert.match(m.html, new RegExp(`expires after ${COSEC_CODE_MINUTES} minutes`));
  assert.match(m.html, /Enter it on the sign-in page/);
  assert.match(m.html, /never ask you for it by phone, email or message/);
  assert.doesNotMatch(m.html + m.text, /we will never ask you for it/);
});

test("short name: set, cleared, capped, kept by a save, and never taken from a sign-up", () => {
  const a = setShortName(base, "  Sample ");
  assert.equal(a.data.shortName, "Sample");
  assert.equal(checkCompany(a).ok, true);
  assert.equal("shortName" in setShortName(a, " ").data, false);
  assert.throws(() => setShortName(base, "x".repeat(41)), /40 characters/);
  assert.equal("shortName" in ownData({ shortName: "Fake" }, TODAY), false);
  assert.equal(checkCompany({ ...base, slug: "access" }).ok, false, "the sign-in page's address cannot be a client's");
});

test("a client's login: a new request is kept, built again from the stored file", () => {
  const sent = addRequest(base, { kind: "Appoint a director", title: "Appoint Jane Tan", detail: "From 1 Jan", opened: "2020-01-01", fee: 999, waitingOn: "client" });
  /* and the browser also tries to change other things */
  const tampered = { ...sent, name: "Hacked", data: { ...sent.data, invoices: [], requests: sent.data.requests?.map((r) => ({ ...r, status: "filed" as const, fee: 1 })) } } as CosecCompany;
  const out = memberChange(base, tampered, TODAY);
  assert.ok(out);
  const r = out.company.data.requests?.[0];
  assert.deepEqual([r?.id, r?.kind, r?.title, r?.detail, r?.status, r?.waitingOn, r?.opened, r?.fee], ["R-0001", "Appoint a director", "Appoint Jane Tan", "From 1 Jan", "received", "fd", TODAY, undefined]);
  assert.equal(out.company.name, base.name);
  assert.equal(out.company.data.invoices?.length, 1, "nothing else from the browser is kept");
  assert.equal(out.note, "R-0001 · Appoint a director");
});

test("a client's login: an open request can be cancelled; nothing else can change", () => {
  const one = addRequest(base, { kind: "Share transfer", opened: "2026-12-01" });
  const two = addRequest(one, { kind: "Dividend declaration", opened: "2026-12-02" });
  const cancel = { ...two, data: { ...two.data, requests: two.data.requests?.map((r, i) => (i === 1 ? { ...r, status: "cancelled" as const } : r)) } } as CosecCompany;
  const out = memberChange(two, cancel, TODAY);
  assert.equal(out?.company.data.requests?.[1].status, "cancelled");
  assert.equal(out?.company.data.requests?.[1].closed, TODAY);
  assert.equal(out?.company.data.requests?.[0].status, "received");

  const not = (incoming: CosecCompany, why: string) => assert.equal(memberChange(two, incoming, TODAY), null, why);
  not(two, "no change");
  not({ ...two, name: "New name" } as CosecCompany, "a detail");
  not({ ...two, data: { ...two.data, invoices: [] } } as CosecCompany, "an invoice");
  not({ ...two, data: { ...two.data, requests: two.data.requests?.map((r) => ({ ...r, status: "cancelled" as const })) } } as CosecCompany, "two cancelled at once");
  not({ ...two, data: { ...two.data, requests: two.data.requests?.map((r, i) => (i === 0 ? { ...r, status: "filed" as const } : r)) } } as CosecCompany, "moving a request on");
  not({ ...two, data: { ...two.data, requests: two.data.requests?.slice(0, 1) } } as CosecCompany, "deleting a request");
  not({ ...two, data: { ...two.data, requests: [...(two.data.requests ?? []), { id: "R-0009", kind: "Free work for nothing", title: "x", status: "received", waitingOn: "fd", opened: TODAY }] } } as unknown as CosecCompany, "a kind that is not on the list");
  not({ ...two, data: { ...two.data, requests: [{ ...(two.data.requests ?? [])[1] }, { ...(two.data.requests ?? [])[0] }, { id: "R-0003", kind: "Share transfer", title: "x", status: "received", waitingOn: "fd", opened: TODAY }] } } as unknown as CosecCompany, "reordering");
});
