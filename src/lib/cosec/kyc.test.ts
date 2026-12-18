import { test } from "node:test";
import assert from "node:assert/strict";
import { KYC_KINDS, isKycKind, kindFromName, kycName, kycPath } from "./kyc-core";

test("kyc: the kind is guessed from the file name", () => {
  assert.equal(kindFromName("Passport - Jan Gruber.pdf"), "id");
  assert.equal(kindFromName("NRIC front and back.jpg"), "id");
  assert.equal(kindFromName("Utility bill March 2026.pdf"), "address");
  assert.equal(kindFromName("Proof of address.pdf"), "address");
  assert.equal(kindFromName("Register of Registrable Controllers.pdf"), "register");
  assert.equal(kindFromName("Form 45 Consent to act as director.pdf"), "consent");
  assert.equal(kindFromName("Share Transfer Form.pdf"), "agreement");
  assert.equal(kindFromName("Certificate of Incorporation - parent.pdf"), "corporate");
  assert.equal(kindFromName("scan001.pdf"), "other");
});

test("kyc: an ID-number-looking token never stays in the name", () => {
  assert.equal(kycName("S1234567D Passport.pdf"), "Passport.pdf");
  assert.equal(kycName("Passport AB1234567 Jan.pdf"), "Passport Jan.pdf");
  assert.equal(kycName("C:\\Users\\x\\Downloads\\NRIC t7654321z.jpg"), "NRIC.jpg");
  assert.ok(!/\d{7}/.test(kycName("G7654321X.pdf")));
  assert.equal(kycName("../../etc/passwd"), "passwd");
  assert.equal(kycName("<>|*"), "KYC file");
  assert.equal(kycName("Proof of address (2026).pdf"), "Proof of address (2026).pdf");
});

test("kyc: paths stay inside the company's folder", () => {
  const p = kycPath("c0ffee", "r4nd", "Passport Jan (copy).pdf");
  assert.equal(p, "c0ffee/r4nd-Passport_Jan_copy_.pdf");
  assert.ok(!p.includes(".."));
  assert.ok(isKycKind("id") && !isKycKind("passport") && Object.keys(KYC_KINDS).length === 7);
});
