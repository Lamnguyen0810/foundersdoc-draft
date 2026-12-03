/**
 * 0335 (Lam, 3 Dec 2026): a cancelled or expired request still said "Please review and approve 3 documents"
 * at the top and "Their turn now" in the signing order, with only the small card on the right saying
 * it was cancelled. Say it once, everywhere on the page. Pure, so it can be tested.
 */
export type PageState = "ready" | "waiting" | "signed" | "voided" | "expired";

export interface ClosedWords {
  heading: string;
  sub: string;
  /** what the signing order shows for anyone who had not signed yet */
  pending: string;
}

export function closedWords(state: PageState, sender?: string | null): ClosedWords | null {
  if (state === "voided")
    return {
      heading: "This request was cancelled",
      sub: `${sender || "Founders Doc"} cancelled this request. Nothing more is needed from you, and nobody can sign or approve it any more.`,
      pending: "Cancelled",
    };
  if (state === "expired")
    return {
      heading: "This link has expired",
      sub: "Nothing can be signed or approved from this link any more. Reply to the email to ask for a new one.",
      pending: "Not signed",
    };
  return null;
}
