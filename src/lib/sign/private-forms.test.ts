import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { privateForm } from "./form-pdf";
import { SIGN_FORMS } from "./forms";
import { OPENED_HOURS, asksWho, makeWho, openedBefore, openedCookie, readWho, whoCookie } from "./link-view";

/* 0397 (Rachel, 17 Dec 2026: "is the LOE on our website… pls take it down") */

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

test("no signing document is a public file: nothing in public/ is a PDF or Word document", () => {
  const docs = files(path.join(process.cwd(), "public")).filter((f) => /\.(pdf|docx?)$/i.test(f));
  assert.deepEqual(docs, []);
});

test("the built-in Letter of Engagement is read from private/, so its link still works", async () => {
  for (const form of Object.values(SIGN_FORMS)) {
    assert.doesNotMatch(form.pdf, /\//, "a file name, not a public path");
    const bytes = await privateForm(form.pdf);
    assert.ok(bytes && bytes.length > 1000, `${form.slug} loads`);
    assert.equal(Buffer.from(bytes!.slice(0, 5)).toString(), "%PDF-");
  }
  assert.equal(await privateForm("../../package.json"), null, "only files in private/sign-forms");
});

test("'someone opened' once per browser: the cookie that says it was opened before", () => {
  assert.equal(openedCookie("letter-of-engagement-with-founders-doc"), "fd_lo_letter-of-engagement-with-founders-doc");
  assert.equal(openedCookie("a b/<c>"), "fd_lo_abc");
  assert.equal(openedBefore("1"), true);
  assert.equal(openedBefore(undefined), false);
  assert.equal(openedBefore("0"), false);
  assert.equal(OPENED_HOURS, 12);
});

test("0397: this device remembers who it is; a new device, an edit or another sender's link is asked again", () => {
  const key = "k".repeat(64);
  const fd = { slug: "engagement", fromFd: true, owner: null, askFirst: false };
  const fd2 = { slug: "nda", fromFd: true, owner: null, askFirst: false };
  const theirs = { slug: "their-nda", fromFd: false, owner: { email: "owner@acme.example" }, askFirst: false };
  assert.equal(asksWho(fd), true, "every Founders Doc link asks");
  assert.equal(asksWho(theirs), false, "another sender's link asks only if set to");
  assert.equal(asksWho({ ...theirs, askFirst: true }), true);
  const now = Date.UTC(2026, 11, 17);
  const c = makeWho(key, fd, { name: "Jane Tan", email: " Jane@Acme.example " }, now);
  assert.equal(c.maxAge, 180 * 86_400);
  assert.deepEqual(readWho(key, fd, c.value, now), { name: "Jane Tan", email: "jane@acme.example" });
  assert.deepEqual(readWho(key, fd2, c.value, now), { name: "Jane Tan", email: "jane@acme.example" }, "one answer for all Founders Doc links");
  assert.equal(whoCookie(fd), whoCookie(fd2));
  assert.equal(readWho(key, theirs, c.value, now), null, "never passed to another sender");
  assert.notEqual(whoCookie(theirs), whoCookie(fd));
  assert.equal(readWho(key, fd, null, now), null, "new device: nothing remembered");
  assert.equal(readWho("x".repeat(64), fd, c.value, now), null, "another key");
  const [body, sig] = c.value.split(".");
  const forged = Buffer.from(JSON.stringify({ n: "Someone Else", e: "else@acme.example", x: now / 1000 + 1000 })).toString("base64url");
  assert.equal(readWho(key, fd, `${forged}.${sig}`, now), null, "edited name or email");
  assert.equal(readWho(key, fd, `${body}.${sig}`, now + 181 * 86_400_000), null, "after 180 days: asked again");
});
