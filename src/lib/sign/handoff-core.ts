/** 0409: the parts of the Word add-in handover that need no database (tested in handoff.test.ts). */

export const HANDOFF_MINUTES = 15;
export const HANDOFF_MAX = 10 * 1024 * 1024;
/** uploads allowed from one address in an hour (the add-in is used by people, not scripts) */
export const HANDOFF_PER_HOUR = 20;

/** the code in the link FD Sign opens with: 32 characters of base64url, nothing else */
export const codeOk = (c: unknown): c is string => typeof c === "string" && /^[A-Za-z0-9_-]{32}$/.test(c);

/** the PDF's name from the Word file's name or path: no folders, no odd characters, ends in .pdf */
export function handoffName(raw: unknown): string {
  const base = (typeof raw === "string" ? raw : "").split(/[\\/]/).pop() ?? "";
  const stem = base.replace(/\.(docx?|docm|dotx|rtf|pdf)$/i, "").replace(/[^\p{L}\p{N} ._()-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 120);
  return `${stem || "Document"}.pdf`;
}

export const expired = (createdIso: string, now = Date.now()) => now - Date.parse(createdIso) > HANDOFF_MINUTES * 60_000;
