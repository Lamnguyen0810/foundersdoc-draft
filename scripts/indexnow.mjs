/**
 * IndexNow (0346): tells Bing, Yandex, Seznam, Naver and the other IndexNow search engines
 * that pages are new or changed, so they are crawled within hours instead of weeks. Free.
 * (Google does not use IndexNow: for Google, use "Request indexing" in Search Console.)
 *
 *   node scripts/indexnow.mjs                      every page in the live sitemap
 *   node scripts/indexnow.mjs /templates/term-sheet /e-signature/docusign-alternatives
 *   node scripts/indexnow.mjs --dry                 list what would be sent, send nothing
 *
 * Run it after a deploy that adds or changes public pages.
 *
 * The key below is not a secret: IndexNow checks it by fetching
 * https://foundersdoc.com/<key>.txt (public/<key>.txt), which proves we own the site.
 * Static .txt files are excluded from the proxy's login check (src/proxy.ts), so the file is reachable.
 */
const SITE = "https://foundersdoc.com";
const HOST = "foundersdoc.com";
const KEY = "a70f68658fa5dfb99d117abe34742593";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const paths = args.filter((a) => !a.startsWith("--"));

async function fromSitemap() {
  const res = await fetch(`${SITE}/sitemap.xml`);
  if (!res.ok) throw new Error(`sitemap.xml: HTTP ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) =>
    m[1].replace(/&amp;/g, "&"),
  );
}

const toUrl = (p) =>
  p.startsWith("http") ? p : `${SITE}${p.startsWith("/") ? p : `/${p}`}`;

const urls = [
  ...new Set(paths.length ? paths.map(toUrl) : await fromSitemap()),
].filter((u) => new URL(u).host === HOST);
if (!urls.length) {
  console.error("No foundersdoc.com addresses to send.");
  process.exit(1);
}
console.log(`${urls.length} page(s)${dry ? " (dry run, nothing sent)" : ""}`);
if (dry) {
  for (const u of urls) console.log("  " + u);
  process.exit(0);
}

/* at most 10,000 addresses per request */
for (let i = 0; i < urls.length; i += 10000) {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: HOST,
      key: KEY,
      keyLocation: `${SITE}/${KEY}.txt`,
      urlList: urls.slice(i, i + 10000),
    }),
  });
  /* 200 = received, 202 = received, key still being checked (normal the first time) */
  const ok = res.status === 200 || res.status === 202;
  console.log(
    `${ok ? "OK" : "FAILED"} ${res.status}${ok ? "" : " " + (await res.text()).slice(0, 300)}`,
  );
  if (!ok) process.exit(1);
}
