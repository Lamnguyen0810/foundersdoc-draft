import { test } from "node:test";
import assert from "node:assert/strict";
import { addsToName, parseCertificateCells, sameName } from "./prior-certificate";

/* 0329: the nationality for a new Option Certificate, read from the holder's earlier one.
   Rows are as pdfCells gives them (pieces far apart kept apart). Specimen people only. */

const top = (values: string[], certify = "THIS IS TO CERTIFY that ______ of ______ of ______ is the Option Holder to acquire up") => [
  ["032", "Option Certificate No.: ____"],
  ["HITPAY PAYMENT SOLUTIONS PTE. LTD."],
  ["OPTION CERTIFICATE"],
  values,
  [certify],
  ["4,400 Class B"],
  ["to a maximum of ________ ESOP Shares in the capital of the Company"],
];

test("all three values on the line above: name, nationality, ID", () => {
  const r = parseCertificateCells(top(["Jamie Ann Specimen", "Australian", "Identification No.: X1234567Z"]), { expectNames: ["Jamie Specimen"], avoidNames: ["Director Person"] });
  assert.equal(r.number, 32);
  assert.equal(r.legalName, "Jamie Ann Specimen");
  assert.equal(r.nationality, "Australian");
  assert.equal(r.idNo, "X1234567Z");
});

test("the ID on the CERTIFY line, and 'Nationality:' written in front", () => {
  const r = parseCertificateCells(top(["Alex Specimen", "Nationality: Ukraine"], "THIS IS TO CERTIFY that ____ of ____ of Identification No.: G7654321Q is the Option Holder"), { expectNames: ["Alex Specimen"] });
  assert.equal(r.nationality, "Ukraine");
  assert.equal(r.idNo, "G7654321Q");
});

test("a misnamed upload (someone else's certificate) fills in nothing", () => {
  const r = parseCertificateCells(top(["Other Person", "Singapore citizenship", "Identification No.: S0000000A"]), { expectNames: ["Taras Specimen"] });
  assert.equal(r.legalName, null);
  assert.equal(r.nationality, null);
  assert.equal(r.idNo, null);
  assert.ok(r.warnings.length);
});

test("never the Director's name, and a placeholder is not a nationality", () => {
  const r = parseCertificateCells(top(["Director Person", "Jamie Specimen", "[nationality]", "Identification No.: S1111111B"]), { expectNames: ["Jamie Specimen"], avoidNames: ["Director Person"] });
  assert.equal(r.legalName, "Jamie Specimen");
  assert.equal(r.nationality, null);
});

test("a middle name on the earlier certificate is added; a different name is only flagged", () => {
  assert.equal(addsToName("Jamie Specimen", "Jamie Ann Specimen"), true);
  assert.equal(addsToName("Jamie Specimen", "Jordan Specimen"), false);
  assert.equal(sameName("HÀ VĂN SPECIMEN", "Ha Van Specimen"), true);
});
