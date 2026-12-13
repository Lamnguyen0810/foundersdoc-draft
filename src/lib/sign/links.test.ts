import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLIENT,
  SENDER,
  canEdit,
  cleanFields,
  clientFields,
  codeLink,
  firstFields,
  okSlug,
  readLink,
  readLinkDetails,
  requestTitle,
  senderName,
  senderSpots,
  signedNote,
  slugFrom,
  waiting,
  type SignLink,
} from "./links";
import { signForm, type PdfText } from "./forms";
import { hintText, signedHints, type Mark } from "./signed-check";

/* 0348 · 0349: signing links set up from the dashboard (sample names only) */
const sig = {
  position: CLIENT,
  kind: "signature",
  page: 2,
  x: 0.1,
  y: 0.2,
  w: 0.3,
  h: 0.05,
};
const mine = {
  position: SENDER,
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
  first: { mode: "once", name: "Alex Tan", title: "Director" },
  cc: "admin@example.com",
  fields: [sig, mine, company, email],
};
type Ok = {
  link: Omit<
    SignLink,
    "active" | "fileName" | "pageCount" | "owner" | "fromFd"
  >;
};
const ok = (r: ReturnType<typeof readLink>) => {
  assert.ok("link" in r, "error" in r ? r.error : "");
  return (r as Ok).link;
};
const bad = (r: ReturnType<typeof readLink>) => (r as { error: string }).error;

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

test("boxes: kept inside the page; the sender only signs; unknown kinds dropped", () => {
  const f = cleanFields(
    [
      sig,
      mine,
      { ...mine, kind: "text" },
      { ...sig, page: 9 },
      { ...sig, x: 0.9 },
      { ...sig, kind: "stamp" },
      { ...sig, position: 3 },
      company,
    ],
    2,
  );
  assert.deepEqual(
    f.map((x) => [x.position, x.kind]),
    [
      [CLIENT, "signature"],
      [SENDER, "signature"],
      [CLIENT, "text"],
    ],
  );
  assert.equal(f[2].fill, "company");
});

test("how the sender signs: once now (needs a name and a box), already on the document, or not at all", () => {
  const once = ok(readLink(base, 2));
  assert.equal(once.first.mode, "once");
  assert.equal(senderSpots(once).length, 1);
  assert.match(
    bad(readLink({ ...base, first: { mode: "once", name: "" } }, 2)),
    /Who signs once now/,
  );
  assert.match(
    bad(readLink({ ...base, fields: [sig, company] }, 2)),
    /Place your signature/,
  );
  /* already signed / not signing: no boxes for the sender, nothing drawn on */
  const already = ok(
    readLink({ ...base, first: { mode: "already", name: "Alex Tan" } }, 2),
  );
  assert.equal(already.first.mode, "already");
  assert.ok(already.fields.every((f) => f.position === CLIENT));
  assert.equal(senderSpots(already).length, 0);
  const none = ok(readLink({ ...base, first: { mode: "none" } }, 2));
  assert.equal(none.first.mode, "none");
  assert.equal(none.first.name, null);
  /* 0348's { fd: { name } } still means "once" */
  assert.equal(
    ok(readLink({ ...base, first: undefined, fd: { name: "Alex Tan" } }, 2))
      .first.mode,
    "once",
  );
});

test("a link needs a name and a signature box for the person signing; copies and Slack are checked", () => {
  assert.match(bad(readLink({ ...base, title: "" }, 2)), /name/);
  assert.match(
    bad(readLink({ ...base, fields: [mine, company] }, 2)),
    /signature box for the person/,
  );
  assert.match(bad(readLink({ ...base, cc: "not-an-email" }, 2)), /Copies/);
  assert.match(
    bad(readLink({ ...base, slackChannel: "#general" }, 2)),
    /Slack/,
  );
});

test("copies: exactly what was typed, and none when left empty", () => {
  assert.deepEqual(
    ok(
      readLink(
        { ...base, cc: "A@Example.com, a@example.com; b@example.com" },
        2,
      ),
    ).cc,
    ["a@example.com", "b@example.com"],
  );
  assert.deepEqual(ok(readLink({ ...base, cc: "" }, 2)).cc, []);
  assert.deepEqual(ok(readLink({ ...base, cc: undefined }, 2)).cc, []);
});

test("no company question: the company box is no longer filled from it", () => {
  assert.ok(
    !ok(readLink({ ...base, askCompany: false }, 2)).fields.some(
      (f) => f.fill === "company",
    ),
  );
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

test("0350: signing for a company (name, UEN) or for themselves (their name where the company goes)", () => {
  const base2 = { name: "Alex Tan", email: "alex@example.com" };
  assert.deepEqual(
    readLinkDetails({ ...base2, signingFor: "self", company: "" }, true),
    {
      details: {
        company: "Alex Tan",
        name: "Alex Tan",
        email: "alex@example.com",
      },
    },
  );
  assert.deepEqual(
    readLinkDetails(
      {
        ...base2,
        signingFor: "company",
        company: "Acme Pte. Ltd.",
        uen: " 202107342d ",
      },
      true,
    ),
    {
      details: {
        company: "Acme Pte. Ltd. (UEN 202107342D)",
        name: "Alex Tan",
        email: "alex@example.com",
      },
    },
  );
  assert.match(
    (
      readLinkDetails(
        { ...base2, signingFor: "company", company: "Acme", uen: "12" },
        true,
      ) as { error: string }
    ).error,
    /UEN/,
  );
  assert.match(
    (
      readLinkDetails(
        { ...base2, signingFor: "company", company: "" },
        true,
      ) as { error: string }
    ).error,
    /company's name/,
  );
  /* the title leaves the UEN out */
  assert.equal(
    requestTitle(
      { title: "Letter of Engagement" },
      {
        company: "Acme Pte. Ltd. (UEN 202107342D)",
        name: "Alex Tan",
        email: "a@b.co",
      },
    ),
    "Letter of Engagement – Acme Pte. Ltd.",
  );
});

test("each request: their boxes with their details filled in, the sender's left out (already drawn)", () => {
  const link = ok(readLink(base, 2));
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
  assert.equal(requestTitle({ title: "NDA" }, d), "NDA – Acme Pte. Ltd.");
  assert.equal(
    requestTitle({ title: "NDA" }, { ...d, company: "" }),
    "NDA – Alex Tan",
  );
});

test("whose link: anyone's own; Founders Doc ones for its admins; who it shows as from", () => {
  const owner = { id: "u1", email: "sam@example.com", name: "Sam Lee" };
  assert.ok(canEdit({ owner }, { id: "u1" }, false));
  assert.ok(
    !canEdit({ owner }, { id: "u2" }, true),
    "an admin can't change someone else's link",
  );
  assert.ok(canEdit({ owner: null }, { id: "u2" }, true));
  assert.ok(!canEdit({ owner: null }, { id: "u2" }, false));
  assert.equal(senderName({ owner, fromFd: false }), "Sam Lee");
  assert.equal(senderName({ owner, fromFd: true }), "Founders Doc");
  assert.equal(senderName({ owner: null, fromFd: true }), "Founders Doc");
  assert.equal(
    signedNote({
      owner,
      fromFd: false,
      first: { mode: "once", name: "Sam Lee", title: null },
    }),
    "Already signed by Sam Lee",
  );
  assert.equal(
    signedNote({
      owner: null,
      fromFd: true,
      first: { mode: "once", name: "Alex Tan", title: null },
    }),
    "Already signed by Founders Doc (Alex Tan)",
  );
  assert.equal(
    signedNote({
      owner,
      fromFd: false,
      first: { mode: "none", name: null, title: null },
    }),
    null,
  );
});

test("is it already signed? a signature-sized image on a signature line, ink notes and signed fields count; a logo doesn't", () => {
  const H = 0.0119;
  const t = (
    page: number,
    str: string,
    x: number,
    y: number,
    w = 0.15,
  ): PdfText => ({ page, str, x, y, w, h: H });
  const texts = [
    t(1, "LETTER OF ENGAGEMENT", 0.3, 0.12, 0.4),
    t(5, "Many thanks,", 0.12, 0.777),
    t(5, "FOR AND ON BEHALF OF", 0.12, 0.8306, 0.2),
  ];
  const img = (
    page: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ): Mark => ({ page, x, y, w, h, kind: "image" });
  /* the logo at the top of page 1, even with a "Date: ____" line under it */
  const withDate = [
    ...texts,
    t(1, "Date:", 0.12, 0.165, 0.04),
    t(1, "_______________", 0.166, 0.165, 0.25),
  ];
  assert.deepEqual(signedHints([img(1, 0.33, 0.08, 0.19, 0.04)], withDate), []);
  assert.deepEqual(signedHints([img(1, 0.4, 0.05, 0.2, 0.04)], texts), []);
  /* a signature on the date line itself would count */
  assert.equal(
    signedHints([img(1, 0.17, 0.135, 0.15, 0.03)], withDate).length,
    1,
  );
  /* a signature image just above "FOR AND ON BEHALF OF" */
  const h = signedHints([img(5, 0.12, 0.79, 0.2, 0.035)], texts);
  assert.equal(h.length, 1);
  assert.equal(h[0].near, "FOR AND ON BEHALF OF");
  assert.match(hintText(h)!, /page 5, by "FOR AND ON BEHALF OF"/);
  /* a full-width banner is not a signature */
  assert.deepEqual(signedHints([img(5, 0, 0.78, 1, 0.05)], texts), []);
  /* ink and signed fields always count */
  assert.equal(
    signedHints(
      [{ page: 3, x: 0.1, y: 0.1, w: 0.1, h: 0.1, kind: "ink" }],
      texts,
    ).length,
    1,
  );
  assert.equal(
    hintText(
      signedHints(
        [{ page: 2, x: 0, y: 0, w: 0.1, h: 0.1, kind: "signed-field" }],
        texts,
      ),
    ),
    "a signed signature field on page 2",
  );
  assert.equal(hintText([]), null);
});

test("the built-in Letter of Engagement becomes a link with the same boxes, signed once by Founders Doc", () => {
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
  assert.equal(link.first.mode, "once");
  assert.equal(link.first.name, "Rachel Wong");
  assert.equal(senderSpots(link).length, 1);
  assert.equal(senderName(link), "Founders Doc");
});

/* 0353: someone else (e.g. the Director) signs once first: emailed their own request; the link waits */
test("links: someone signs once first", () => {
  const invite = {
    ...base,
    first: {
      mode: "invite",
      name: "Alex Tan",
      title: "Director",
      email: "Alex@Example.com ",
    },
  };
  const l = ok(readLink(invite, 2));
  assert.equal(l.first.mode, "invite");
  assert.equal(l.first.email, "alex@example.com");
  assert.ok(waiting(l));
  assert.ok(!waiting(ok(readLink(base, 2))));
  /* their boxes stay on the link, and become their own signature boxes on their request */
  assert.equal(senderSpots({ ...l, first: { ...l.first, mode: "once" } }).length, 1);
  const theirs = firstFields(l);
  assert.equal(theirs.length, 1);
  assert.equal(theirs[0].position, CLIENT);
  assert.equal(theirs[0].kind, "signature");
  assert.equal(theirs[0].y, 0.6);
  assert.ok(!("fill" in theirs[0]));
  /* nothing is stamped on copies, and no "already signed" note, until they have signed */
  assert.equal(
    signedNote({ owner: null, fromFd: true, first: l.first }),
    null,
  );
  assert.match(
    bad(readLink({ ...invite, first: { ...invite.first, name: "" } }, 2)),
    /Who signs first\? Add their name/,
  );
  assert.match(
    bad(readLink({ ...invite, first: { ...invite.first, email: "alex" } }, 2)),
    /valid email/,
  );
  assert.match(
    bad(readLink({ ...invite, fields: [sig, company] }, 2)),
    /Place Alex Tan's signature/,
  );
});

test("0382: a link asks who they are first only when that is switched on", () => {
  const off = readLink(base, 2);
  const on = readLink({ ...base, askFirst: true }, 2);
  const odd = readLink({ ...base, askFirst: "yes" }, 2);
  assert.ok("link" in off && "link" in on && "link" in odd);
  if ("link" in off && "link" in on && "link" in odd) assert.deepEqual([off.link.askFirst, on.link.askFirst, odd.link.askFirst], [false, true, false]);
});
