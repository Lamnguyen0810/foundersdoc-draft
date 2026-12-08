import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formFields,
  formSpots,
  formTitle,
  readDetails,
  signForm,
  type PdfText,
} from "./forms";

/* 0347: the text of the Letter of Engagement as pdf.js reads it (page fractions, from the real PDF) */
const H = 0.0119;
const t = (
  page: number,
  str: string,
  x: number,
  y: number,
  w = 0.1,
): PdfText => ({ page, str, x, y, w, h: H });
const LINE = "__________________________________";
const letter: PdfText[] = [
  t(1, "Date:", 0.121, 0.165, 0.04),
  t(1, "_________________", 0.166, 0.165, 0.159),
  t(1, "__________", 0.325, 0.165, 0.093),
  t(1, "Commencement Date", 0.188, 0.587),
  t(5, "Many", 0.123, 0.777, 0.041),
  t(5, "FOR", 0.123, 0.8306, 0.034),
  t(5, "BEHALF", 0.259, 0.8306, 0.066),
  t(5, "Name:", 0.123, 0.862, 0.05),
  t(5, "Rachel", 0.244, 0.862, 0.052),
  t(6, "CLIENT", 0.33, 0.1, 0.061),
  t(6, "ACKNOWLEDGEMENT", 0.395, 0.1, 0.184),
  t(6, LINE, 0.123, 0.2208, 0.3176),
  t(6, "For and on behalf of", 0.123, 0.2659, 0.161),
  t(6, LINE, 0.3324, 0.2659, 0.3176),
  t(6, "Name:", 0.123, 0.2959, 0.049),
  t(6, LINE, 0.3324, 0.2959, 0.3176),
  t(6, "Designation:", 0.123, 0.326, 0.093),
  t(6, "Authorised Signatory", 0.3324, 0.326, 0.156),
  t(6, "Email:", 0.123, 0.356, 0.047),
  t(6, LINE, 0.3324, 0.356, 0.3176),
];

test("the client's boxes go on the blank lines next to their labels", () => {
  const s = formSpots(letter)!;
  assert.ok(s);
  assert.equal(s.signature.page, 6);
  assert.ok(
    s.signature.y + s.signature.h > 0.2208 &&
      s.signature.y + s.signature.h < 0.2208 + H,
    "signature sits on the line above 'For and on behalf of'",
  );
  for (const [k, row] of [
    ["company", 0.2659],
    ["name", 0.2959],
    ["email", 0.356],
  ] as const) {
    assert.equal(s[k].page, 6);
    assert.ok(Math.abs(s[k].x - 0.3324) < 1e-9, `${k} starts at the line`);
    assert.ok(s[k].y < row + H && s[k].y + s[k].h > row, `${k} is on its row`);
  }
  /* the date line on page 1 is printed in two pieces: one box over both */
  assert.equal(s.date?.page, 1);
  assert.ok(Math.abs(s.date!.w - (0.325 + 0.093 - 0.166)) < 1e-6);
});

test("Founders Doc's signature goes between 'Many thanks,' and its signature line, not over them", () => {
  const fd = formSpots(letter)!.fd!;
  assert.equal(fd.page, 5);
  assert.ok(fd.y > 0.777 + H, "below Many thanks");
  assert.ok(fd.y + fd.h < 0.8306, "above FOR AND ON BEHALF OF");
});

test("no boxes when the letter's labels are missing", () => {
  assert.equal(formSpots(letter.filter((x) => x.str !== "Email:")), null);
  assert.equal(
    formSpots(letter.filter((x) => x.str !== "ACKNOWLEDGEMENT")),
    null,
  );
});

test("details: cleaned, and what is missing is said plainly", () => {
  const ok = readDetails({
    company: "  Acme   Pte. Ltd. ",
    name: "Alex\nTan",
    email: " ALEX@Example.com ",
  });
  assert.deepEqual(ok, {
    details: {
      company: "Acme Pte. Ltd.",
      name: "Alex Tan",
      email: "alex@example.com",
    },
  });
  assert.match(
    (
      readDetails({ company: "", name: "Alex Tan", email: "a@b.co" }) as {
        error: string;
      }
    ).error,
    /company/,
  );
  assert.match(
    (
      readDetails({ company: "Acme", name: "", email: "a@b.co" }) as {
        error: string;
      }
    ).error,
    /full name/,
  );
  assert.match(
    (
      readDetails({ company: "Acme", name: "Alex Tan", email: "nope" }) as {
        error: string;
      }
    ).error,
    /email/,
  );
});

test("the client's fields: signature, date and their details filled in (signer 1)", () => {
  const f = formFields(formSpots(letter)!, {
    company: "Acme Pte. Ltd.",
    name: "Alex Tan",
    email: "alex@example.com",
  });
  assert.deepEqual(
    f.map((x) => x.kind),
    ["signature", "date", "text", "text", "text"],
  );
  assert.ok(f.every((x) => x.position === 1));
  assert.deepEqual(
    f.filter((x) => x.kind === "text").map((x) => x.value),
    ["Acme Pte. Ltd.", "Alex Tan", "alex@example.com"],
  );
});

test("links: only the ones that exist", () => {
  assert.equal(signForm("engagement")?.role, "Client");
  assert.equal(signForm("toString"), null);
  assert.equal(signForm("nope"), null);
  assert.equal(
    formTitle(signForm("engagement")!, {
      company: "Acme Pte. Ltd.",
      name: "A",
      email: "a@b.co",
    }),
    "Letter of Engagement with Founders Doc – Acme Pte. Ltd.",
  );
});
