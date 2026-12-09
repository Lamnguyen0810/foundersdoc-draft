import { test } from "node:test";
import assert from "node:assert/strict";
import {
  certDone,
  weeklyCounts,
  weeklyEmail,
  weeklySubject,
} from "./weekly-email";

/* 0357: the Friday update on who has signed (sample names only) */
const item = {
  company: "HitPay",
  slug: "hitpay",
  contact_name: "Alex Tan",
  today_text: "11 Dec 2026",
  vestings: [
    {
      vest_date_text: "1 Dec 2026",
      tranche: 2,
      certificates: [
        {
          holder: "Jo Lim",
          people: [
            { name: "Alex Tan", role: "Director", signed_on: "6 Dec 2026" },
            { name: "Jo Lim", role: "Option Holder", signed_on: null },
          ],
        },
        {
          holder: "Sam Lee",
          people: [
            { name: "Alex Tan", role: "Director", signed_on: "6 Dec 2026" },
            { name: "Sam Lee", role: "Option Holder", signed_on: "7 Dec 2026" },
          ],
        },
      ],
    },
  ],
  dashboard: "https://foundersdoc.com/esop/hitpay",
};

test("esop weekly: subject, counts and who is still to sign", () => {
  assert.equal(
    weeklySubject(item),
    "FD x HitPay ESOP: Weekly Signing Update | Vesting 1 Dec 2026",
  );
  assert.equal(
    weeklySubject({ ...item, vestings: [item.vestings[0], item.vestings[0]] }),
    "FD x HitPay ESOP: Weekly Signing Update",
  );
  assert.deepEqual(weeklyCounts(item), {
    total: 2,
    done: 1,
    open: 1,
    waiting: ["Jo Lim"],
    signatures: 4,
    signed: 3,
    pct: 75,
  });
  assert.equal(certDone(item.vestings[0].certificates[1]), true);
  assert.equal(certDone({ holder: "x", people: [] }), false);
});

test("esop weekly: the email shows signed and not signed, links the dashboard, no names in the sign-off", () => {
  const m = weeklyEmail(item);
  assert.match(m.html, /Dear Alex,/);
  assert.match(m.html, /Pending signature: <b[^>]*>Jo Lim<\/b>/);
  assert.match(m.html, /Signed 7 Dec 2026/);
  assert.match(m.html, />Pending</);
  /* the progress bar on top: 3 of 4 signatures */
  assert.match(m.html, />75%</);
  assert.match(m.html, /3 OF 4 SIGNATURES/);
  /* one part per certificate, with names: Jo Lim pending (plain light grey), Sam Lee completed (black) */
  assert.match(m.html, />Jo Lim<\/p><p[^>]*>Pending</);
  assert.match(m.html, />Sam Lee<\/p><p[^>]*>Completed</);
  assert.match(m.html, /width="100%" height="14" bgcolor="#e7e6e1"/);
  assert.match(m.html, /width="100%" height="14" bgcolor="#161616"/);
  assert.doesNotMatch(m.html, /#b5b4ae/);
  assert.match(m.html, /VESTING 1 DEC 2026 &middot; TRANCHE 2/);
  assert.match(m.html, /href="https:\/\/foundersdoc\.com\/esop\/hitpay"/);
  assert.match(m.text, /Jo Lim \(Option Holder\): pending/);
  assert.match(m.text, /Kind regards,\nFounders Doc$/);
  assert.doesNotMatch(m.html + m.text, /Rachel/);
});
