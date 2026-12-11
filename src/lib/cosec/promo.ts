import type { CosecCompany } from "./types";

/**
 * "More from Founders Doc" on a client's dashboard (0376; Rachel, 11 Dec
 * 2026): FD Sign, FD ESOP, FD AI and FD Consult, a line each and a link to
 * its own page. No prices and no offers here: each product's page has those.
 * Pure.
 */

export type Promo = { key: "sign" | "esop" | "ai" | "consult"; name: string; kind: string; line: string; href: string; cta: string; icon: "pen" | "coins" | "sparkle" | "chat" };

export const PROMOS: Promo[] = [
  { key: "sign", name: "FD Sign", kind: "E-signature", line: "Send a document for signing online. Signers need no account: a private link, a one-time code and a full audit trail.", href: "/e-signature", cta: "See FD Sign", icon: "pen" },
  { key: "esop", name: "FD ESOP", kind: "ESOP dashboard", line: "Your option holders, grants, vesting dates and certificates in one place, with approvals and reminders before each vesting.", href: "/esop-software", cta: "See FD ESOP", icon: "coins" },
  { key: "ai", name: "FD AI", kind: "Document drafting", line: "Draft an NDA, an employment agreement, a shareholders' agreement and more around your answers, in minutes.", href: "/templates", cta: "Browse the templates", icon: "sparkle" },
  { key: "consult", name: "FD Consult", kind: "Speak to a lawyer", line: "Book a consultation with a Founders Doc lawyer when a matter needs more than a template.", href: "/fd-consult", cta: "Book a consultation", icon: "chat" },
];

/** What to show on this file: nothing if the team switched it off; not FD ESOP again when the larger ESOP card is on. */
export function promosFor(c: Pick<CosecCompany, "data">): Promo[] {
  if (c.data.promos === false) return [];
  return PROMOS.filter((p) => !(p.key === "esop" && c.data.esopCard));
}
