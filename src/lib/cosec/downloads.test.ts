import { test } from "node:test";
import assert from "node:assert/strict";
import { downloadPrice, fileName, fileRule, previewKind, priceLabel } from "./downloads";

const base = { team: false, selfOwner: false, clientFiles: true, paidDownloads: true, paid: false };

test("0442 downloads: the team and a self-kept dashboard's owner open everything free", () => {
  assert.equal(fileRule({ ...base, team: true }), "free");
  assert.equal(fileRule({ ...base, selfOwner: true }), "free");
  assert.equal(fileRule({ ...base, team: true, clientFiles: false }), "free");
});

test("0442 downloads: a client: nothing until client files are on, then preview free and download once paid", () => {
  assert.equal(fileRule({ ...base, clientFiles: false }), "soon");
  assert.equal(fileRule({ ...base, paidDownloads: false }), "download");
  assert.equal(fileRule(base), "preview-or-pay");
  assert.equal(fileRule({ ...base, paid: true }), "download");
});

test("0442 downloads: S$2 unless set, kept between S$0.50 and S$50", () => {
  assert.equal(downloadPrice(undefined), 200);
  assert.equal(downloadPrice(""), 200);
  assert.equal(downloadPrice("abc"), 200);
  assert.equal(downloadPrice("300"), 300);
  assert.equal(downloadPrice("10"), 50);
  assert.equal(downloadPrice("999999"), 5000);
  assert.equal(priceLabel(200), "S$2");
  assert.equal(priceLabel(250), "S$2.50");
});

test("0442 downloads: PDFs and pictures preview; Word files do not; names lose their number", () => {
  assert.equal(previewKind("acme/x/1-Form 45.pdf"), "pdf");
  assert.equal(previewKind("acme/x/2-scan.JPG"), "image");
  assert.equal(previewKind("acme/x/3-Resolutions.docx"), null);
  assert.equal(fileName("acme/x/12-Form 45 Signed.pdf"), "Form 45 Signed.pdf");
});
