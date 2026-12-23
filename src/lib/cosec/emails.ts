import type { CosecDocument } from "./types";

/**
 * A client's emails on the dashboard (0374; Rachel, 11 Dec 2026).
 *
 *   - Only emails between Founders Doc and the client are shown to the
 *     client. Anything with someone else on it stays with the team.
 *   - A BLOCKED party's emails never go on the dashboard at all: an email
 *     they sent is refused; one that copies, addresses or quotes them is
 *     kept for the team only and LOCKED, so it can never be shown to the
 *     client by mistake.
 *   - Every attachment becomes a document, with its versions kept: drafts,
 *     signed copies and earlier Bizfiles sit under the latest one.
 *
 * Pure: the rules are tested without a mailbox or a database.
 */

export type Party = { name?: string; email: string };
export type EmailAttachment = { name: string; size: number; type: string; path?: string };
export type CosecEmail = {
  id: string;
  messageId: string;
  sentAt: string; // ISO
  subject: string;
  from: Party;
  to: Party[];
  cc: Party[];
  body: string;
  attachments: EmailAttachment[];
  /** "client": shown to the client. "team": Founders Doc only. */
  visibility: "client" | "team";
  /** Can never be shown to the client (it mentions a blocked party). */
  locked?: boolean;
  /** Why it is team only, in plain words. */
  reason?: string;
};

/** 0436: Founders Doc's own Microsoft 365 address too (the "FD Admin Group" is copied on cosec emails from it),
 *  so an email copied to it is still between Founders Doc and the client, not one with an outsider on it. */
export const FD_DOMAINS = ["foundersdoc.com", "netorgft8080607.onmicrosoft.com"];
/**
 * 0378: Founders Doc's own Slack channels' mail-in addresses (an email copied
 * to a channel so the team sees it there). They are not people and not a third
 * party: they are left out when an email is sorted, and are not kept or shown.
 */
export const FD_CHANNEL_DOMAINS = ["foundersdoc.slack.com", "fdclientworkspace.slack.com"];

const low = (s?: string) => (s ?? "").trim().toLowerCase();
const domainOf = (email: string) => low(email).split("@")[1] ?? "";

/** Blocked patterns: an email address, a domain ("@x.com") or a name. Matched without regard to case. */
export function matchesBlocked(text: string, blocked: string[]): string | null {
  const t = low(text);
  for (const b of blocked.map(low).filter((x) => x.length >= 3)) if (t.includes(b)) return b;
  return null;
}

/** The client's addresses: full addresses ("a@b.com") or whole domains ("@b.com" or "b.com"). */
export function isClient(email: string, clientEmails: string[]): boolean {
  const e = low(email);
  return clientEmails.map(low).some((c) => (c.includes("@") && !c.startsWith("@") ? e === c : domainOf(e) === c.replace(/^@/, "")));
}
export const isFd = (email: string) => FD_DOMAINS.includes(domainOf(email));
export const isFdChannel = (email: string) => FD_CHANNEL_DOMAINS.includes(domainOf(email));
export const withoutChannels = (list: Party[]) => list.filter((p) => !isFdChannel(p.email));

/** How an email got where it is when someone chose by hand: "Check again" leaves those alone. */
export const BY_HAND = { client: "Shown to the client by hand.", team: "Kept for the team by hand." } as const;
export const byHand = (reason?: string | null) => reason === BY_HAND.client || reason === BY_HAND.team;

export type Verdict = { action: "refuse"; reason: string } | { action: "keep"; visibility: "client" | "team"; locked?: boolean; reason?: string };

/**
 * Where an email may go.
 *
 *   refuse        a blocked party sent it
 *   team, locked  a blocked party is addressed, copied or quoted in it
 *   team          someone outside Founders Doc and the client is on it, or
 *                 the client's addresses are not set yet
 *   client        only Founders Doc and the client are on it
 */
export function classifyEmail(e: Pick<CosecEmail, "from" | "to" | "cc" | "subject" | "body">, clientEmails: string[], blocked: string[]): Verdict {
  if (matchesBlocked(`${e.from.name ?? ""} ${e.from.email}`, blocked)) return { action: "refuse", reason: "Sent by a blocked party: never on the dashboard." };
  const others = withoutChannels([...e.to, ...e.cc]);
  if (others.some((p) => matchesBlocked(`${p.name ?? ""} ${p.email}`, blocked)) || matchesBlocked(`${e.subject}\n${e.body}`, blocked)) {
    return { action: "keep", visibility: "team", locked: true, reason: "A blocked party is on this email or quoted in it: team only, always." };
  }
  if (!clientEmails.length) return { action: "keep", visibility: "team", reason: "The client's email addresses are not set yet (Settings)." };
  const all = [e.from, ...others];
  const outside = all.filter((p) => !isFd(p.email) && !isClient(p.email, clientEmails));
  if (outside.length) return { action: "keep", visibility: "team", reason: `Someone outside Founders Doc and the client is on it: ${Array.from(new Set(outside.map((p) => low(p.email)))).slice(0, 3).join(", ")}` };
  if (!all.some((p) => isFd(p.email)) || !all.some((p) => isClient(p.email, clientEmails))) return { action: "keep", visibility: "team", reason: "Not between Founders Doc and the client." };
  return { action: "keep", visibility: "client" };
}

/** "RE: FW: Fwd: Subject" → "Subject", for grouping a thread under one title. */
export const threadSubject = (s: string) => {
  let out = s.trim();
  for (let i = 0; i < 8; i++) {
    const next = out.replace(/^\s*(re|fw|fwd|回复|转发)\s*(\[\d+\])?\s*:\s*/i, "");
    if (next === out) break;
    out = next;
  }
  return out.replace(/\s+/g, " ").trim() || "(no subject)";
};

/** Emails by thread subject, the thread with the newest email first; newest first inside a thread. */
export function byThread<T extends { subject: string; sentAt: string }>(emails: T[]): { subject: string; emails: T[] }[] {
  const map = new Map<string, T[]>();
  for (const e of emails) {
    const k = threadSubject(e.subject).toLowerCase();
    map.set(k, [...(map.get(k) ?? []), e]);
  }
  return [...map.values()]
    .map((list) => ({ subject: threadSubject(list[0].subject), emails: [...list].sort((a, b) => b.sentAt.localeCompare(a.sentAt)) }))
    .sort((a, b) => b.emails[0].sentAt.localeCompare(a.emails[0].sentAt));
}

/* ── Attachments become documents ─────────────────────────────────────── */

/** Signature logos, calendar invites and the like are not documents. */
export function isDocumentFile(a: { name: string; size: number; type: string; inline?: boolean }): boolean {
  const n = low(a.name);
  if (!n || /\.(ics|vcf|p7s|asc|html?)$/.test(n)) return false;
  if (/^image\//.test(a.type) && (a.inline || a.size < 40_000)) return false;
  return /\.(pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g|zip|xml|xbrl)$/.test(n);
}

const FOLDERS: [RegExp, string][] = [
  [/bizfile|business profile|biz ?profile/, "Bizfile"],
  [/register|rorc|controller|nominee/, "Registers"],
  /* 0380: what a company is set up with, kept together and near the top. */
  [/constitution|incorporation|name application|name reservation|memorandum|articles of association|\bm&?aa?\b/, "Incorporation"],
  [/\bagm\b|annual general/, "AGM"],
  [/financial statement|\bfs\b|accounts|xbrl|compilation|audit/, "Financial statements"],
  [/\btax\b|\beci\b|form c|iras|computation/, "Tax"],
  [/resolution|minutes|drcr|dr in writing|consent to act/, "Resolutions"],
  [/esop|option|grant|vesting/, "ESOP"],
  /* 0380: a receipt is not always ours to bill (an ACRA filing receipt, a bank slip), so only invoices go to Billing. */
  [/invoice|\binv[- ]?\d/, "Billing"],
  [/engagement|\bloe\b|proposal|quotation|kyc/, "Engagement"],
];

const NOT_A_NAME = new Set(["pte", "ltd", "private", "limited", "llp", "inc", "the", "and", "of", "co", "company", "holdings", "group", "singapore", "sg"]);
/** The words of the company's own name. A file called "<Company> AGM 2026.pdf" is sorted by "AGM", never by a word in the company's name (0380: a company named "… ESOP …" had its files land in ESOP). */
const nameWords = (company?: string) => low(company).replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length >= 2 && !NOT_A_NAME.has(w));
const without = (text: string, words: string[]) => (words.length ? ` ${text} `.replace(new RegExp(`\\b(${words.join("|")})\\b`, "g"), " ").replace(/\s+/g, " ").trim() : text);

export const folderOf = (name: string, subject = "", company?: string) => {
  const words = nameWords(company);
  const n = without(low(name).replace(/\.[a-z0-9]{2,5}$/, "").replace(/[_\-.]+/g, " "), words);
  const byName = FOLDERS.find(([re]) => re.test(n));
  if (byName) return byName[1];
  return FOLDERS.find(([re]) => re.test(without(low(subject), words)))?.[1] ?? "Other";
};

export const statusOf = (name: string): CosecDocument["status"] => {
  const n = low(name).replace(/[_\-.]+/g, " ");
  if (/\b(signed|executed|completed|fully signed)\b/.test(n)) return "signed";
  if (/\b(draft|redline|clean|for review|for signing|for signature|v\d+)\b/.test(n)) return "draft";
  return undefined;
};

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december";
const DATES = new RegExp(`\\b\\d{1,2}(st|nd|rd|th)? (${MONTHS}) \\d{2,4}\\b|\\b(${MONTHS}) \\d{2,4}\\b|\\b\\d{4} \\d{2} \\d{2}\\b|\\b\\d{2} \\d{2} \\d{2,4}\\b|\\b\\d{6,8}\\b`, "g");

/** The same document across versions: the file name without dates, version marks and "signed" / "draft". */
export function familyOf(name: string): string {
  return low(name)
    .replace(/\.[a-z0-9]{2,5}$/, "")
    .replace(/[_\-.()[\]]+/g, " ")
    .replace(DATES, " ")
    .replace(/\b(as at|as of|dated)\b/g, " ")
    .replace(/\b(signed|executed|completed|fully|draft|final|redline|clean|copy|for review|for signing|for signature|v\d+|\d{1,2})\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const realDate = (y: number, m: number, d: number): string | undefined => {
  if (y < 2000 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : undefined;
};

/**
 * "Bizfile as at 23 Sep 2026.pdf" → "2026-09-23": the date the document itself speaks to, if its name says.
 *
 * 0379: also the way Founders Doc names files, day first and no spaces:
 * "Bizfile as at 230926.pdf" → 23 Sep 2026, and "23.09.2026" / "23092026".
 * `notAfter` is the day the file was received: a document cannot speak to a
 * later day, which helps with a number that could be read two ways (ddmmyy
 * or yymmdd): the reading nearest to that day, and never after it, is taken.
 */
export function dateInName(name: string, notAfter?: string): string | undefined {
  const n = low(name).replace(/\.[a-z0-9]{2,5}$/, "").replace(/[_\-.()]+/g, " ");
  const ok = (iso?: string) => (iso && (!notAfter || iso <= notAfter) ? iso : undefined);
  const a = n.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (${MONTHS}) (\\d{4})\\b`));
  if (a) return `${a[3]}-${String(MON[a[2].slice(0, 3)]).padStart(2, "0")}-${a[1].padStart(2, "0")}`;
  const b = n.match(/\b(20\d{2}) (\d{2}) (\d{2})\b/);
  if (b && realDate(+b[1], +b[2], +b[3])) return realDate(+b[1], +b[2], +b[3]);
  const c = n.match(/\b(\d{2}) (\d{2}) (20\d{2})\b/);
  if (c && realDate(+c[3], +c[2], +c[1])) return realDate(+c[3], +c[2], +c[1]);
  const e = n.match(/\b(\d{8})\b/)?.[1];
  if (e) {
    const ymd = e.startsWith("20") ? realDate(+e.slice(0, 4), +e.slice(4, 6), +e.slice(6, 8)) : undefined;
    const dmy = realDate(+e.slice(4, 8), +e.slice(2, 4), +e.slice(0, 2));
    if (ymd ?? dmy) return ymd ?? dmy;
  }
  const six = n.match(/\b(\d{6})\b/)?.[1] ?? n.match(/\b(\d{2}) (\d{2}) (\d{2})\b/)?.slice(1, 4).join("");
  if (six) {
    const dmy = ok(realDate(2000 + +six.slice(4, 6), +six.slice(2, 4), +six.slice(0, 2)));
    const ymd = ok(realDate(2000 + +six.slice(0, 2), +six.slice(2, 4), +six.slice(4, 6)));
    /* Both real dates: with the day it was received known, the one nearer to it; otherwise day first. */
    if (dmy && ymd && notAfter) return dmy >= ymd ? dmy : ymd;
    if (dmy ?? ymd) return dmy ?? ymd;
  }
  return undefined;
}

const tidy = (name: string) => name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();

/** The documents an email's attachments become (already filtered to real documents). */
export function documentsFrom(e: Pick<CosecEmail, "id" | "subject" | "sentAt" | "visibility">, attachments: EmailAttachment[], company?: string): CosecDocument[] {
  const sent = e.sentAt.slice(0, 10);
  return attachments.map((a) => ({
    title: tidy(a.name),
    folder: folderOf(a.name, e.subject, company),
    date: dateInName(a.name, sent) ?? sent,
    received: sent,
    status: statusOf(a.name),
    signed: statusOf(a.name) === "signed" || undefined,
    family: familyOf(a.name) || low(tidy(a.name)),
    path: a.path,
    emailId: e.id,
    teamOnly: e.visibility === "team" || undefined,
  }));
}

/** The documents of the emails only the team may see. They are worked out from the emails each time, and never saved on the client's file. */
export function teamDocuments(emails: CosecEmail[], company?: string): CosecDocument[] {
  return emails.filter((e) => e.visibility === "team").flatMap((e) => documentsFrom(e, e.attachments.filter((a) => a.path), company));
}

/** A file the team uploads on its own (not with an email). */
export function documentFromFile(name: string, path: string, today: string, company?: string): CosecDocument {
  return { title: tidy(name), folder: folderOf(name, "", company), date: dateInName(name, today) ?? today, received: today, status: statusOf(name), signed: statusOf(name) === "signed" || undefined, family: familyOf(name) || low(tidy(name)), path };
}

/** A file name that is safe as a place in storage: letters, numbers, dot, dash, underscore, space. */
export const safeFileName = (n: string) => n.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, " ").trim().slice(-120) || "file";

/* ── Versions ─────────────────────────────────────────────────────────── */

export type DocEntry = { d: CosecDocument; i: number };
export type Family = { key: string; folder: string; latest: DocEntry; earlier: DocEntry[] };

/** The folders in the order they are shown: the Bizfile and the registers first. */
export const FOLDER_ORDER = ["Bizfile", "Registers", "Incorporation", "AGM", "Financial statements", "Tax", "Resolutions", "ESOP", "Engagement", "Billing", "Other"];
const rank = (f: string) => (FOLDER_ORDER.indexOf(f) < 0 ? FOLDER_ORDER.length : FOLDER_ORDER.indexOf(f));

/**
 * Documents as families of versions. The latest is the newest by date; on the
 * same day a signed copy beats a draft, and a later entry beats an earlier one.
 */
export function families(docs: CosecDocument[]): Family[] {
  const map = new Map<string, DocEntry[]>();
  docs.forEach((d, i) => {
    /* 0379: a company has one Bizfile. Whatever each copy was named, they are versions of it, the latest by the date it speaks to. */
    const key = d.folder.toLowerCase() === "bizfile" ? "bizfile|bizfile" : `${d.folder}|${d.family ?? familyOf(d.title) ?? d.title}`.toLowerCase();
    map.set(key, [...(map.get(key) ?? []), { d, i }]);
  });
  const weight = (x: DocEntry) => `${x.d.date ?? ""}|${x.d.status === "signed" || x.d.signed ? 2 : x.d.status === "draft" ? 0 : 1}|${String(x.i).padStart(6, "0")}`;
  return [...map.entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => weight(b).localeCompare(weight(a)));
      return { key, folder: sorted[0].d.folder, latest: sorted[0], earlier: sorted.slice(1) };
    })
    .sort((a, b) => rank(a.folder) - rank(b.folder) || (b.latest.d.date ?? "").localeCompare(a.latest.d.date ?? "") || a.latest.d.title.localeCompare(b.latest.d.title));
}

/** The newest Bizfile on the file and the date it speaks to ("latest as at"). */
export function latestBizfile(docs: CosecDocument[]): CosecDocument | undefined {
  return docs.filter((d) => d.folder === "Bizfile").sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))[0];
}

/* ── Check again (0378) ───────────────────────────────────────────────── */

export type Resort = { id: string; action: "remove" } | { id: string; action: "set"; visibility: "client" | "team"; locked: boolean; reason?: string; to: Party[]; cc: Party[] };

/**
 * Sort the emails already on a dashboard again, by the rules as they stand
 * now (the client's addresses or the blocked list may have changed since).
 * Returns only what has to change.
 *
 *   - sent by a now-blocked party      → remove (it may not be on the dashboard)
 *   - mentions a now-blocked party     → team only, locked
 *   - locked already                   → stays locked, always
 *   - shown or kept by hand            → left as someone chose
 *   - anything else                    → where the rules put it today
 */
export function resort(emails: CosecEmail[], clientEmails: string[], blocked: string[]): Resort[] {
  const out: Resort[] = [];
  const same = (a: Party[], b: Party[]) => a.length === b.length;
  for (const e of emails) {
    const to = withoutChannels(e.to);
    const cc = withoutChannels(e.cc);
    const scrubbed = !same(to, e.to) || !same(cc, e.cc);
    const v = classifyEmail({ ...e, to, cc }, clientEmails, blocked);
    if (v.action === "refuse") {
      out.push({ id: e.id, action: "remove" });
      continue;
    }
    const locked = !!e.locked || !!v.locked;
    const keep = !locked && byHand(e.reason);
    const visibility = locked ? "team" : keep ? e.visibility : v.visibility;
    const reason = e.locked && !v.locked ? e.reason : keep ? e.reason : v.reason;
    if (scrubbed || visibility !== e.visibility || locked !== !!e.locked || (reason ?? "") !== (e.reason ?? "")) out.push({ id: e.id, action: "set", visibility, locked, reason, to, cc });
  }
  return out;
}
