import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLIENT,
  FD,
  cleanFields,
  clientFields,
  codeLink,
  fdSpots,
  okSlug,
  readLink,
  readLinkDetails,
  requestTitle,
  slugFrom,
} from "./links";
import { signForm, type PdfText } from "./forms";

/* 0348: FD Sign links set up from the dashboard (sample names only) */
const sig = {
  position: CLIENT,
  kind: "signature",
  page: 2,
  x: 0.1,
  y: 0.2,
  w: 0.3,
  h: 0.05,
};
const fdSig = {
  position: FD,
  kind: "signature",
  page: 2,
  x: 0.1,
  y: 0.6,
  w: 0.3,
  h: 0.05,
};
const company = {
  position: CLIENT,
  kind: "text",
  page: 2,
  x: 0.4,
  y: 0.3,
  w: 0.3,
  h: 0.02,
  label: "Company",
  fill: "company",
};
const email = {
  position: CLIENT,
  kind: "text",
  page: 2,
  x: 0.4,
  y: 0.35,
  w: 0.3,
  h: 0.02,
  label: "Email",
  fill: "email",
};
const base = {
  title: "Letter of Engagement",
  askCompany: true,
  fd: { name: "Alex Tan", title: "Director" },
  cc: "admin@example.com",
  fields: [sig, fdSig, company, email],
};

test("web addresses: made from the name, only letters, numbers and dashes", () => {
  assert.equal(
    slugFrom("Letter of Engagement (2026) – Founders Doc"),
    "letter-of-engagement-2026-founders-doc",
  );
  assert.equal(slugFrom("Café NDA"), "cafe-nda");
  assert.ok(okSlug("engagement"));
  assert.ok(!okSlug("ab"));
  assert.ok(!okSlug("-engagement"));
  assert.ok(!okSlug("Engagement"));
});

test("boxes: kept inside the page; Founders Doc only signs; unknown kinds dropped", () => {
  const f = cleanFields(
    [
      sig,
      fdSig,
      { ...fdSig, kind: "text" },
      { ...sig, page: 9 },
      { ...sig, x: 0.9 },
      { ...sig, kind: "stamp" },
      { ...sig, position: 3 },
      company,
    ],
    2,
  );
  assert.equal(f.length, 3);
  assert.deepEqual(
    f.map((x) => [x.position, x.kind]),
    [
      [CLIENT, "signature"],
      [FD, "signature"],
      [CLIENT, "text"],
    ],
  );
  assert.equal(f[2].fill, "company");
  assert.equal(f[2].required, true);
});

test("a link needs a name, a signature for the person signing, and Founders Doc's when it signs", () => {
  assert.ok("link" in readLink(base, 2));
  assert.match(
    (readLink({ ...base, title: "" }, 2) as { error: string }).error,
    /name/,
  );
  assert.match(
    (readLink({ ...base, fields: [fdSig, company] }, 2) as { error: string })
      .error,
    /signature box for the person/,
  );
  assert.match(
    (readLink({ ...base, fields: [sig, company] }, 2) as { error: string })
      .error,
    /Founders Doc's signature/,
  );
  assert.match(
    (readLink({ ...base, fd: { name: "" } }, 2) as { error: string }).error,
    /Who signs for Founders Doc/,
  );
  assert.match(
    (readLink({ ...base, cc: "not-an-email" }, 2) as { error: string }).error,
    /Copies/,
  );
  assert.match(
    (readLink({ ...base, slackChannel: "#general" }, 2) as { error: string })
      .error,
    /Slack/,
  );
});

test("settings are tidied: address from the name, copies listed, no Founders Doc boxes when it doesn't sign", () => {
  const r = readLink(
    { ...base, cc: "A@Example.com, a@example.com; b@example.com" },
    2,
  ) as { link: { slug: string; cc: string[]; heading: string; role: string } };
  assert.equal(r.link.slug, "letter-of-engagement");
  assert.deepEqual(r.link.cc, ["a@example.com", "b@example.com"]);
  assert.equal(r.link.heading, "Letter of Engagement");
  assert.equal(r.link.role, "Client");
  const off = readLink({ ...base, fd: null }, 2) as {
    link: { fd: unknown; fields: Array<{ position: number }> };
  };
  assert.equal(off.link.fd, null);
  assert.ok(off.link.fields.every((f) => f.position === CLIENT));
  /* no company question: the company box is no longer filled from it */
  const noCo = readLink({ ...base, askCompany: false }, 2) as {
    link: { fields: Array<{ fill?: string | null }> };
  };
  assert.ok(!noCo.link.fields.some((f) => f.fill === "company"));
});

test("the person's details: company only when the link asks for it", () => {
  assert.deepEqual(
    readLinkDetails(
      { company: "", name: "Alex Tan", email: "ALEX@example.com" },
      false,
    ),
    { details: { company: "", name: "Alex Tan", email: "alex@example.com" } },
  );
  assert.match(
    (
      readLinkDetails(
        { company: "", name: "Alex Tan", email: "a@b.co" },
        true,
      ) as { error: string }
    ).error,
    /company/,
  );
  assert.match(
    (
      readLinkDetails({ name: "Alex Tan", email: "nope" }, false) as {
        error: string;
      }
    ).error,
    /email/,
  );
});

test("each request: their boxes with their details filled in, Founders Doc's left out (already drawn)", () => {
  const link = (
    readLink(base, 2) as { link: Parameters<typeof clientFields>[0] }
  ).link;
  const d = {
    company: "Acme Pte. Ltd.",
    name: "Alex Tan",
    email: "alex@example.com",
  };
  const f = clientFields(link, d);
  assert.ok(f.every((x) => x.position === CLIENT));
  assert.deepEqual(
    f.filter((x) => x.kind === "text").map((x) => x.value),
    ["Acme Pte. Ltd.", "alex@example.com"],
  );
  assert.ok(f.every((x) => !("fill" in x)));
  assert.equal(fdSpots(link).length, 1);
  assert.equal(requestTitle({ title: "NDA" }, d), "NDA – Acme Pte. Ltd.");
  assert.equal(
    requestTitle({ title: "NDA" }, { ...d, company: "" }),
    "NDA – Alex Tan",
  );
});

test("the built-in Letter of Engagement becomes a link with the same boxes (it can be moved to the dashboard)", () => {
  const H = 0.0119;
  const t = (
    page: number,
    str: string,
    x: number,
    y: number,
    w = 0.1,
  ): PdfText => ({ page, str, x, y, w, h: H });
  const L = "__________________________________";
  const texts = [
    t(1, "Date:", 0.121, 0.165, 0.04),
    t(1, "_______________", 0.166, 0.165, 0.25),
    t(5, "Many", 0.123, 0.777),
    t(5, "FOR", 0.123, 0.8306, 0.034),
    t(5, "BEHALF", 0.259, 0.8306),
    t(6, "ACKNOWLEDGEMENT", 0.395, 0.1),
    t(6, L, 0.123, 0.2208, 0.3176),
    t(6, "For and on behalf of", 0.123, 0.2659, 0.161),
    t(6, L, 0.3324, 0.2659, 0.3176),
    t(6, "Name:", 0.123, 0.2959, 0.049),
    t(6, L, 0.3324, 0.2959, 0.3176),
    t(6, "Email:", 0.123, 0.356, 0.047),
    t(6, L, 0.3324, 0.356, 0.3176),
  ];
  const link = codeLink(signForm("engagement")!, texts, 8)!;
  assert.equal(link.slug, "engagement");
  assert.deepEqual(
    link.fields
      .filter((f) => f.position === CLIENT)
      .map((f) => f.fill ?? f.kind),
    ["signature", "date", "company", "name", "email"],
  );
  assert.equal(fdSpots(link).length, 1);
  assert.equal(link.fd?.name, "Rachel Wong");
  const f = clientFields(link, {
    company: "Acme",
    name: "Alex Tan",
    email: "a@b.co",
  });
  assert.deepEqual(
    f.filter((x) => x.kind === "text").map((x) => x.value),
    ["Acme", "Alex Tan", "a@b.co"],
  );
});
