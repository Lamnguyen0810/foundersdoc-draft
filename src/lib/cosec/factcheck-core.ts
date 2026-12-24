/** 0413: the Cosec fact-check page, the parts that need no database (tested in cosec.test.ts). */

export const FC_PICKS = ["Done", "Not done yet", "Not required", "Don't know"] as const;
export type FcPick = (typeof FC_PICKS)[number];
export const isFcPick = (v: unknown): v is FcPick => typeof v === "string" && (FC_PICKS as readonly string[]).includes(v);
export const FC_MAX = 25 * 1024 * 1024;

export type FcFile = { path: string; name: string; size: number; type: string };
/** kind: q = a question, f = one filing to confirm, a = accepted already (shown for the record) */
export type FcQuestion = { id: string; client: string; company: string | null; slug: string | null; kind: "q" | "f" | "a"; num: string | null; area: string; due: string | null; found: string; ask: string; docs: string[]; info: boolean };
export type FcAnswer = { answer: string; pick: FcPick | null; doneOn: string | null; filedBy: string | null; files: FcFile[]; answeredBy: string | null; updatedAt: string };
export type FcView = { ready: boolean; questions: FcQuestion[]; answers: Record<string, FcAnswer>; /** 0439: the one client this link is for, or null for every client */ scope?: string | null };

/** 0439: a link may be for one client only (cosec_fc_links.client); a link without one sees every client. */
export function fcInScope(client: string, scope: string | null | undefined): boolean {
  return !scope || client === scope;
}

/** a file's name as kept: no folders, no odd characters, no ID-number-looking token */
export function fcFileName(raw: string): string {
  const base = (raw.split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001f]/g, "");
  const noIds = base.replace(/\b[STFGM]\d{7}[A-Z]\b/gi, "").replace(/\b[A-Z]{1,2}\d{6,9}\b/g, "");
  return noIds.replace(/[^\p{L}\p{N} ._()&,'-]/gu, " ").replace(/\s+/g, " ").replace(/\s+\./g, ".").replace(/^[\s.]+/, "").trim().slice(0, 180) || "File";
}

/** how many need an answer, and how many have one (the "for information" ones and the accepted ones are not counted) */
export function fcProgress(qs: FcQuestion[], answers: Record<string, unknown>): { total: number; done: number; pct: number } {
  const counted = qs.filter((q) => q.kind !== "a" && !q.info);
  const done = counted.filter((q) => answers[q.id]).length;
  return { total: counted.length, done, pct: counted.length ? Math.round((done / counted.length) * 100) : 0 };
}

/** where a related document opens on the client's dashboard (documents filtered to it, emails, or the locked KYC) */
export function fcDocHref(slug: string | null, doc: string): string | null {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) return null;
  const base = `/cosec/${slug}`;
  if (/^(passport|proof of address|form 45|kyc:)/i.test(doc)) return `${base}/kyc`;
  if (/(email|whatsapp) of/i.test(doc)) return `${base}/emails`;
  const inv = doc.match(/INV-\d{4}/);
  const term = inv ? inv[0] : /^bizfile/i.test(doc) ? "Bizfile" : doc;
  return `${base}/documents?q=${encodeURIComponent(term)}`;
}
