import { test } from "node:test";
import assert from "node:assert/strict";
import { batchSignedEmail, batchSignedSubject } from "./batch-signed-email";
import { esopSubject } from "./subjects";

/* 0356: the company hears once every Option Certificate of a vesting is signed (sample names only) */
const item = {
  company: "HitPay",
  slug: "hitpay",
  contact_name: "Alex Tan",
  vest_date_text: "1 Dec 2026",
  tranche: 2,
  certificates: [
    { holder: "Sam Lee", signed_on: "7 Dec 2026" },
    { holder: "Jo Lim", signed_on: "8 Dec 2026" },
  ],
  dashboard: "https://foundersdoc.com/esop/hitpay",
};

test("esop batch signed: subject in the house format", () => {
  assert.equal(
    batchSignedSubject(item),
    "FD x HitPay ESOP: All 2 Option Certificates Signed | Vesting 1 Dec 2026",
  );
  assert.equal(
    esopSubject("batch_signed", {
      company: "HitPay",
      vest_date_text: "1 Dec 2026",
      count: 1,
    }),
    "FD x HitPay ESOP: Option Certificate Signed | Vesting 1 Dec 2026",
  );
});

test("esop batch signed: email lists every certificate, links the dashboard, signs off as Founders Doc", () => {
  const m = batchSignedEmail(item);
  assert.match(m.html, /Hi Alex,/);
  assert.match(m.html, /Sam Lee/);
  assert.match(m.html, /Jo Lim/);
  assert.match(m.html, /Tranche 2/);
  assert.match(m.html, /href="https:\/\/foundersdoc\.com\/esop\/hitpay"/);
  assert.match(m.html, /hitpay-logo\.png/);
  assert.match(m.text, /Sam Lee \(Tranche 2\): signed 7 Dec 2026/);
  assert.match(m.text, /Best,\nFounders Doc$/);
  assert.doesNotMatch(m.html + m.text, /Rachel/);
  /* no contact name: a neutral greeting */
  assert.match(
    batchSignedEmail({ ...item, contact_name: null }).text,
    /^Hi there,/,
  );
});
