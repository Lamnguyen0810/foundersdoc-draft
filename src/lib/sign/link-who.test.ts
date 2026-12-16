import { test } from "node:test";
import assert from "node:assert/strict";
import { cameFrom, cleanMadeFor, countryName, device, isBot, isPrefetch, linkFor, maybeAutomatic, openedLine, postOpened } from "./link-who";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const real = { ua: CHROME, acceptLanguage: "en-SG,en;q=0.9", secFetchDest: "document", country: "SG", host: "foundersdoc.com" };

test("a visitor nobody can name: the line says what is known, and no more", () => {
  assert.equal(openedLine("Letter of Engagement", real), "🔗 FD Sign link · someone opened *Letter of Engagement* · Singapore · Windows, Chrome");
  assert.equal(openedLine("Letter of Engagement", { ...real, ua: IPHONE, secFetchDest: null, referer: "https://www.linkedin.com/feed/" }), "🔗 FD Sign link · someone opened *Letter of Engagement* · Singapore · iPhone, Safari · came from LinkedIn");
  /* Nothing known at all still reads as a sentence. */
  assert.equal(openedLine("NDA", { ua: IPHONE, acceptLanguage: "en" }), "🔗 FD Sign link · someone opened *NDA* · iPhone, Safari");
});

test("a team member trying the link is named; anyone else signed in has their email masked", () => {
  assert.equal(openedLine("Letter of Engagement", { ...real, account: { name: "Sample Lawyer", email: "Sample.Lawyer@foundersdoc.com" } }), "🔗 FD Sign link · *Sample Lawyer* (Founders Doc team, signed in) opened *Letter of Engagement* · Singapore · Windows, Chrome");
  assert.equal(openedLine("NDA", { ...real, account: { email: "jane@client.example" } }), "🔗 FD Sign link · *jane* (j***@client.example, signed in) opened *NDA* · Singapore · Windows, Chrome");
});

test("one person's own copy of the link: the line says whose copy was opened", () => {
  assert.equal(linkFor("https://foundersdoc.com/sign/form/letter-of-engagement", " Jane Tan (Acme) "), "https://foundersdoc.com/sign/form/letter-of-engagement?for=Jane+Tan+%28Acme%29");
  assert.equal(linkFor("https://foundersdoc.com/sign/form/x", "J"), null);
  assert.equal(openedLine("Letter of Engagement", { ...real, madeFor: "Jane Tan (Acme)" }), "🔗 FD Sign link · someone opened *Letter of Engagement* · the copy made for *Jane Tan (Acme)* · Singapore · Windows, Chrome");
  /* What is typed after ?for= can never add formatting, a link or a mention to the Slack line. */
  assert.equal(cleanMadeFor("<!channel> *bold* <https://evil.example|click> `x`"), "channel bold https evil.example click x");
  assert.equal(cleanMadeFor(["Tan & Co.", "second"]), "Tan & Co.");
  assert.equal(cleanMadeFor("陳大文"), "陳大文");
  assert.equal(cleanMadeFor("x".repeat(200))?.length, 60);
  assert.equal(cleanMadeFor(undefined), null);
  assert.doesNotMatch(openedLine("NDA", { ...real, madeFor: "<!here> @everyone" }), /[<>@!]/);
  assert.doesNotMatch(openedLine("Bad *title* <x>", real), /Bad \*title\*|<x>/);
});

test("previews, crawlers and scripts are not people; the LinkedIn app's own browser is", () => {
  for (const ua of ["Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)", "WhatsApp/2.23.20.0 A", "TelegramBot (like TwitterBot)", "LinkedInBot/1.0 (compatible; Mozilla/5.0)", "facebookexternalhit/1.1", "Mozilla/5.0 (compatible; Googlebot/2.1)", "python-requests/2.31", "curl/8.4.0", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/120.0", "vercel-screenshot/1.0", "", null]) assert.equal(isBot(ua), true, String(ua));
  for (const ua of [CHROME, IPHONE, "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [LinkedInApp]/9.30", "Mozilla/5.0 (Linux; Android 13; CUBOT_X30) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36"]) assert.equal(isBot(ua), false, ua);
});

test("a browser loading the page ahead of time is not a visit", () => {
  assert.equal(isPrefetch("prefetch;prerender"), true);
  assert.equal(isPrefetch("prefetch"), true);
  assert.equal(isPrefetch("preview"), true);
  assert.equal(isPrefetch(null), false);
  assert.equal(isPrefetch(""), false);
});

test("a machine pretending to be a browser is posted with a note, not hidden", () => {
  assert.equal(maybeAutomatic(real), false);
  assert.equal(maybeAutomatic({ ua: IPHONE, acceptLanguage: "en-SG" }), false);
  assert.equal(maybeAutomatic({ ...real, acceptLanguage: null }), true);
  assert.equal(maybeAutomatic({ ...real, secFetchDest: null }), true);
  /* An app's built-in browser is given the benefit of the doubt. */
  assert.equal(maybeAutomatic({ ua: "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36", acceptLanguage: "en" }), false);
  assert.match(openedLine("NDA", { ...real, secFetchDest: null }), /someone opened \*NDA\* · Singapore · Windows, Chrome · _may be an automatic link check \(email security\), not a person_$/);
  /* Someone signed in is a person. */
  assert.doesNotMatch(openedLine("NDA", { ...real, secFetchDest: null, account: { email: "a@foundersdoc.com" } }), /automatic/);
});

test("device, country and where they came from", () => {
  assert.equal(device("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15"), "Mac, Safari");
  assert.equal(device("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"), "Windows, Edge");
  assert.equal(device("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36"), "Android, Samsung Internet");
  assert.equal(device("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [LinkedInApp]/9.30"), "iPhone, LinkedIn app");
  assert.equal(device(null), null);
  assert.equal(countryName("sg"), "Singapore");
  assert.equal(countryName("VN"), "Vietnam");
  assert.equal(countryName("XX"), null);
  assert.equal(countryName("Singapore"), null);
  assert.equal(countryName(null), null);
  assert.equal(cameFrom("https://foundersdoc.com/pricing", "foundersdoc.com"), "our website");
  assert.equal(cameFrom("https://www.foundersdoc.com/", "foundersdoc.com"), "our website");
  assert.equal(cameFrom("https://mail.google.com/mail/u/0/", "foundersdoc.com"), "Gmail");
  assert.equal(cameFrom("https://www.google.com.sg/", "foundersdoc.com"), "Google");
  assert.equal(cameFrom("https://outlook.office.com/mail/", "foundersdoc.com"), "Outlook");
  assert.equal(cameFrom("https://www.somefirm.example/links", "foundersdoc.com"), "somefirm.example");
  assert.equal(cameFrom("not a url", "foundersdoc.com"), null);
  assert.equal(cameFrom(null, "foundersdoc.com"), null);
});

/* ── 0382: a link that asks who they are before the document ─────────────── */

test("a link that asks first: the pass is for one link, for 12 hours, and cannot be made up", async () => {
  const { makePass, passOk, viewCookie, VIEW_HOURS } = await import("./link-view");
  const now = Date.parse("2026-12-14T02:00:00Z");
  const pass = makePass("secret-a", "letter-of-engagement", now);
  assert.equal(pass.maxAge, VIEW_HOURS * 3600);
  assert.equal(passOk("secret-a", "letter-of-engagement", pass.value, now + 60_000), true);
  /* not another link, not after it runs out, not with another secret, not edited */
  assert.equal(passOk("secret-a", "another-link", pass.value, now), false);
  assert.equal(passOk("secret-a", "letter-of-engagement", pass.value, now + (VIEW_HOURS * 3600 + 5) * 1000), false);
  assert.equal(passOk("secret-b", "letter-of-engagement", pass.value, now), false);
  const [exp, sig] = pass.value.split(".");
  assert.equal(passOk("secret-a", "letter-of-engagement", `${Number(exp) + 3600}.${sig}`, now), false);
  assert.equal(passOk("secret-a", "letter-of-engagement", `${exp}.${sig.slice(0, -2)}xx`, now), false);
  /* a far-off expiry is refused even if someone could sign it */
  assert.equal(passOk("secret-a", "letter-of-engagement", makePass("secret-a", "letter-of-engagement", now + 40 * 3_600_000).value, now), false);
  for (const bad of ["", null, undefined, "abc", "123", ".", "1.2.3"]) assert.equal(passOk("secret-a", "letter-of-engagement", bad, now), false, String(bad));
  assert.equal(viewCookie("letter-of-engagement"), "fd_lv_letter-of-engagement");
  assert.equal(viewCookie("x; Path=/ evil"), "fd_lv_xPathevil");
});

test("a link that asks first: Slack says who is viewing, with the email masked", async () => {
  const { viewingLine } = await import("./link-who");
  assert.equal(viewingLine("Letter of Engagement", { name: "Jane Tan", email: "Jane@Acme.example" }, real), "👤 FD Sign link · *Jane Tan* (j***@acme.example) is viewing *Letter of Engagement* · Singapore · Windows, Chrome");
  assert.equal(viewingLine("NDA", { name: "Test Person", email: "t@x.example" }, {}), "🧪 TEST · 👤 FD Sign link · *Test Person* (t***@x.example) is viewing *NDA*");
  /* what they type can never add formatting, a link or a mention */
  assert.doesNotMatch(viewingLine("NDA", { name: "<!channel> *x* <https://a.example|y>", email: "a@b.example" }, {}), /[<>]|\*x\*/);
  /* before they have said: the "opened" line notes that they were asked */
  assert.equal(openedLine("NDA", { ...real, asked: true }), "🔗 FD Sign link · someone opened *NDA* · Singapore · Windows, Chrome · asked for their name before the document");
  assert.doesNotMatch(openedLine("NDA", { ...real }), /asked for their name/);
});

test("0397: a Founders Doc link posts 'opened' only once we know who; other people's links post every open", () => {
  const fd = { fromFd: true, owner: null };
  const builtIn = { fromFd: false, owner: null };
  const theirs = { fromFd: false, owner: { id: "u1", email: "owner@acme.example", name: "Acme" } };
  assert.equal(postOpened(fd, {}), false, "anonymous visitor: wait for their name and email");
  assert.equal(postOpened(builtIn, {}), false, "the built-in letter is Founders Doc's too");
  assert.equal(postOpened(fd, { madeFor: "Acme Pte. Ltd." } as never), false, "a copy made for someone is not enough: it can be forwarded");
  assert.equal(postOpened(fd, { known: { name: "Jane Tan", email: "jane@acme.example" } }), true, "this device gave a name and email before");
  assert.equal(postOpened(fd, { account: { email: "jane@foundersdoc.com", name: "Jane" } }), true, "a signed-in team member is named");
  assert.equal(postOpened(theirs, {}), true, "their own link: unchanged");
});

test("0397: a visitor remembered on this device is named on every 'opened' line", () => {
  const v = { ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", acceptLanguage: "en", secFetchDest: "document", country: "SG" };
  assert.equal(openedLine("Letter of Engagement", { ...v, known: { name: "Jane Tan", email: "Jane@Acme.example" } }), "👤 FD Sign link · *Jane Tan* (j***@acme.example) opened *Letter of Engagement* again · Singapore · Windows, Chrome");
  assert.match(openedLine("NDA", { ...v, known: { name: "Test Person", email: "x@acme.example" } }), /^🧪 TEST · /);
  assert.doesNotMatch(openedLine("NDA", { ...v, known: { name: "<!here> *bold*", email: "x@acme.example" } }), /<!here>|\*bold\*/);
});
