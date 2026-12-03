/**
 * 0332: who sees the holders' documents on an approval page, and what each document is called there.
 * Pure, so it can be tested.
 */

/** Founders Doc's own approvers (Vercel: FD_REVIEW_EMAILS, comma separated; default the admin inbox). */
export function reviewers(env = process.env.FD_REVIEW_EMAILS): string[] {
  return (env?.trim() ? env : "administrator@foundersdoc.com")
    .split(/[\s,;]+/)
    .map((x) => x.trim().toLowerCase())
    .filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
}
export const isReviewer = (email: string | null | undefined, env?: string) => !!email && reviewers(env).includes(email.trim().toLowerCase());

const TOP_UP = /supplemental|top[\s_-]?up/i;

/** "Letter of Grant", "Top-up Letter of Grant", "Option Certificate · Tranche 2", "Top-up Option Certificate · Tranche 3" */
export function reviewLabel(kind: string, tranche: number | null, fileName: string, label: string | null): { text: string; order: number } {
  const top = label === "Top-up" || (!label && TOP_UP.test(fileName));
  if (kind === "letter_of_grant") return { text: top ? "Top-up Letter of Grant" : "Letter of Grant", order: top ? 1 : 0 };
  const t = tranche ? ` · Tranche ${tranche}` : "";
  return { text: `${top ? "Top-up " : ""}Option Certificate${t}`, order: 10 + (tranche ?? 9) * 2 + (top ? 1 : 0) };
}
