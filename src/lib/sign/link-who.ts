/**
 * 0381 (Rachel, 11 Dec 2026: "Not me. Wonder who that is"): what can honestly be said about whoever opened
 * an FD Sign link. The link is public, so a visitor has no name until they type one. What IS known:
 *
 *   - they are signed in to FD AI (a team member trying the link): their name
 *   - the link was made for one person ("…/sign/form/<slug>?for=Jane Tan"): who it was made for
 *   - the country, the device and where they came from
 *   - it looks like an automatic check (an email security scan), not a person
 *
 * No IP address is shown or kept. Pure, so it can be tested.
 */

export type Visitor = {
  ua?: string | null;
  acceptLanguage?: string | null;
  /** Sec-Purpose / Purpose / X-Purpose / X-Moz: a browser fetching the page ahead of a visit that may never happen */
  purpose?: string | null;
  secFetchDest?: string | null;
  /** ISO country code from the host (IP country only, as on the sign-up line) */
  country?: string | null;
  referer?: string | null;
  /** our own host, to tell "from our site" apart */
  host?: string | null;
  /** ?for=… on the link: who the sender made this copy of the link for */
  madeFor?: string | null;
  /** signed in to FD AI */
  account?: { name?: string | null; email: string } | null;
  /** 0382: this link asks for a name and email first, and this visitor has not given them yet */
  asked?: boolean;
  /** 0397: the name and email this browser gave before (remembered on this device), not confirmed until they sign */
  known?: { name: string; email: string } | null;
};

/* Link previews, crawlers and scripts: not a person opening the link. "linkedinbot", not "linkedin": the LinkedIn app's own browser is a real person. */
const BOT =
  /bot\b|bot\/|crawl|spider|preview|facebookexternalhit|whatsapp|slackbot|slack-imgproxy|telegrambot|discordbot|skypeuripreview|linkedinbot|embedly|vkshare|pinterest|curl|wget|python|node-fetch|go-http|headless|lighthouse|pagespeed|okhttp|axios|java\/|libwww|scrapy|httpclient|postman|insomnia|uptime|pingdom|datadog|vercel|urlscan|virustotal|safelinks|proofpoint|mimecast|barracuda/i;
export const isBot = (ua: string | null | undefined) => !ua || BOT.test(ua);

/** The browser is loading the page ahead of time (address-bar prediction, link prefetch): nobody has opened it. */
export const isPrefetch = (purpose: string | null | undefined) => /prefetch|prerender|preview/i.test(purpose ?? "");

/**
 * Looks like a machine that pretends to be a browser (email security scans open every link in an email):
 * no language sent, or a Chrome / Edge / Firefox that does not send what every real one sends.
 * Not certain, so the line is still posted, with a note.
 */
export function maybeAutomatic(v: Visitor): boolean {
  const ua = v.ua ?? "";
  if (!(v.acceptLanguage ?? "").trim()) return true;
  /* An app's own built-in browser is left out of this test: some of them send less than a full browser does. */
  const modern = /(Chrome|Chromium|Edg|Firefox)\/\d+/.test(ua) && !/FBAN|FBAV|Instagram|Line\/|LinkedInApp|MicroMessenger|; wv\)/.test(ua);
  return modern && !(v.secFetchDest ?? "").trim();
}

export function device(ua: string | null | undefined): string | null {
  const u = ua ?? "";
  if (!u) return null;
  const os = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /CrOS/.test(u) ? "Chromebook" : /Mac OS X|Macintosh/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : null;
  const app = /LinkedInApp/.test(u) ? "LinkedIn app" : /FBAN|FBAV/.test(u) ? "Facebook app" : /Instagram/.test(u) ? "Instagram app" : /Line\//.test(u) ? "LINE app" : /MicroMessenger/.test(u) ? "WeChat" : null;
  const browser = app ?? (/Edg(e|A|iOS)?\//.test(u) ? "Edge" : /SamsungBrowser/.test(u) ? "Samsung Internet" : /OPR\/|Opera/.test(u) ? "Opera" : /Firefox\/|FxiOS/.test(u) ? "Firefox" : /Chrome\/|CriOS/.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : null);
  return [os, browser].filter(Boolean).join(", ") || null;
}

const SOURCES: [RegExp, string][] = [
  [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/, "LinkedIn"],
  [/(^|\.)google\.[a-z.]+$/, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, "X"],
  [/^mail\.google\.com$/, "Gmail"],
  [/outlook\.|office\.com$|office365\.com$|(^|\.)live\.com$/, "Outlook"],
  [/(^|\.)slack\.com$/, "Slack"],
  [/teams\.microsoft\.com$|(^|\.)teams\.live\.com$/, "Teams"],
  [/(^|\.)whatsapp\.com$/, "WhatsApp"],
  [/(^|\.)telegram\.org$|(^|\.)t\.me$/, "Telegram"],
];

/** Where they came from, from the page that linked here. Most apps and email programs send nothing. */
export function cameFrom(referer: string | null | undefined, host: string | null | undefined): string | null {
  if (!referer) return null;
  let h = "";
  try {
    h = new URL(referer).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (!h) return null;
  const own = (host ?? "").toLowerCase().replace(/:\d+$/, "");
  if (own && (h === own || h === `www.${own}` || `www.${h}` === own)) return "our website";
  if (h === "mail.google.com") return "Gmail";
  return SOURCES.find(([re]) => re.test(h))?.[1] ?? h.replace(/^www\./, "").slice(0, 60);
}

export function countryName(code: string | null | undefined): string | null {
  const c = (code ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c) || c === "XX" || c === "T1") return null;
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(c) ?? null;
  } catch {
    return null;
  }
}

/**
 * ?for=… : who this copy of the link was made for. Typed by the sender, so it is kept short and plain
 * (letters, numbers and a little punctuation), and it can never add formatting or a link to the Slack line.
 */
export function cleanMadeFor(v: unknown): string | null {
  const s = (Array.isArray(v) ? v[0] : v) as unknown;
  if (typeof s !== "string") return null;
  const t = s
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} .,'’&()\-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .trim();
  return t.length >= 2 ? t : null;
}

/** The link with who it is for on the end: one person's own copy of a public link. */
export function linkFor(url: string, who: string): string | null {
  const w = cleanMadeFor(who);
  if (!w) return null;
  const u = new URL(url);
  u.searchParams.set("for", w);
  return u.toString();
}

const plain = (s: string) => s.replace(/[*_~`<>|]/g, " ").replace(/\s+/g, " ").trim();
const maskEmail = (email: string) => {
  const e = email.trim().toLowerCase();
  const [user = "", domain = ""] = e.split("@");
  return domain === "foundersdoc.com" ? e : `${user.slice(0, 1)}***@${domain}`;
};

/** The Slack line for "someone opened the link", saying as much as is honestly known. */
/**
 * 0397 (Lam, 17 Dec 2026: "all notification must have the details of that person"): on a Founders Doc link, Slack
 * only hears from someone whose name and email we have: a team member signed in to FD AI, or a visitor whose browser
 * gave them before (remembered on that device). Anyone else is asked first, and the line comes when they answer
 * ("… is viewing"). A copy made for someone (?for=) is not enough on its own: anyone it is forwarded to has it too.
 * Other people's own links are unchanged: their owners asked for every open.
 */
export function postOpened(link: { fromFd: boolean; owner: unknown | null }, v: Pick<Visitor, "account" | "known">): boolean {
  const fd = link.fromFd || !link.owner;
  if (!fd) return true;
  return Boolean(v.account?.email || v.known?.email);
}

export function openedLine(title: string, v: Visitor): string {
  const t = `*${plain(title)}*`;
  const facts = [countryName(v.country), device(v.ua)].filter(Boolean) as string[];
  const from = cameFrom(v.referer, v.host);
  const madeFor = cleanMadeFor(v.madeFor);
  if (v.account?.email) {
    const email = v.account.email.trim().toLowerCase();
    const team = email.endsWith("@foundersdoc.com");
    const name = plain(v.account.name?.trim() || email.split("@")[0]).slice(0, 80);
    return `🔗 FD Sign link · *${name}* (${team ? "Founders Doc team" : maskEmail(email)}, signed in) opened ${t}${facts.length ? ` · ${facts.join(" · ")}` : ""}`;
  }
  /* 0397: they gave their name and email on this device before */
  if (v.known?.email) {
    const test = /\btest\b/i.test(v.known.name) ? "🧪 TEST · " : "";
    const parts = [madeFor ? `the copy made for *${madeFor}*` : null, ...facts].filter(Boolean);
    return `${test}👤 FD Sign link · *${plain(v.known.name).slice(0, 80)}* (${maskEmail(v.known.email)}) opened ${t} again${parts.length ? ` · ${parts.join(" · ")}` : ""}`;
  }
  const parts = [
    madeFor ? `the copy made for *${madeFor}*` : null,
    ...facts,
    from ? `came from ${from}` : null,
    maybeAutomatic(v) ? "_may be an automatic link check (email security), not a person_" : v.asked ? "asked for their name before the document" : null,
  ].filter(Boolean);
  return `🔗 FD Sign link · someone opened ${t}${parts.length ? ` · ${parts.join(" · ")}` : ""}`;
}

/**
 * 0382: a link that asks who they are first. The visitor has given their name and email, so the line can say
 * who is looking at the document. The email is what they typed: it is confirmed by a code only when they sign.
 */
export function viewingLine(title: string, d: { name: string; email: string }, v: Visitor): string {
  const test = /\btest\b/i.test(d.name) ? "🧪 TEST · " : "";
  const facts = [countryName(v.country), device(v.ua)].filter(Boolean) as string[];
  const madeFor = cleanMadeFor(v.madeFor);
  const parts = [madeFor ? `the copy made for *${madeFor}*` : null, ...facts].filter(Boolean);
  return `${test}👤 FD Sign link · *${plain(d.name).slice(0, 80)}* (${maskEmail(d.email)}) is viewing *${plain(title)}*${parts.length ? ` · ${parts.join(" · ")}` : ""}`;
}
