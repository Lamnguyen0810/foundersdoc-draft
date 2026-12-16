import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { privateForm } from "./form-pdf";
import { SIGN_FORMS } from "./forms";
import { OPENED_DAYS, openedBefore, openedCookie } from "./link-view";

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
  assert.equal(OPENED_DAYS, 30);
});
