import type { CosecCompany } from "./types";

/**
 * Share capital in words, and the shares that members hold (0395).
 *
 * A Bizfile lists each class (ordinary, preference) on its own row, and counts
 * treasury shares in the issued number. Tapmad-style files have both, so the
 * old single-class line ("1,800,000 ordinary shares issued") was not the whole
 * truth. Pure.
 */

type Shares = NonNullable<CosecCompany["data"]["shares"]>;

const n = (x: number) => x.toLocaleString("en-SG");
const lower = (s?: string) => (s ?? "ordinary").toLowerCase();
const cur = (c?: string) => (!c || c === "SGD" ? "S$" : c === "USD" ? "US$" : `${c} `);
const amt = (x: number, c?: string) => `${cur(c)}${x.toLocaleString("en-SG", { maximumFractionDigits: 2 })}`;

/** "1,800,000 ordinary and 1,910,623 preference shares (120,000 ordinary held as treasury shares)". */
export function sharesText(s: Shares | undefined, withAmount = false): string {
  if (!s) return "";
  const rows = s.classes?.length ? s.classes : [{ class: s.class ?? "Ordinary", issued: s.issued, amount: s.amount, currency: s.currency }];
  const parts = rows.map((r) => `${n(r.issued)} ${lower(r.class)}${withAmount && r.amount !== undefined ? ` (${amt(r.amount, r.currency)})` : ""}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `${list} shares${s.treasury ? ` (${n(s.treasury)} ordinary held as treasury shares)` : ""}`;
}

/** The shares members hold: issued less treasury shares. The base for each holder's percentage. */
export const heldBase = (c: Pick<CosecCompany, "data">): number => {
  const s = c.data.shares;
  const sum = (c.data.shareholders ?? []).reduce((t, h) => t + h.shares, 0);
  return s ? s.issued - (s.treasury ?? 0) : sum;
};
