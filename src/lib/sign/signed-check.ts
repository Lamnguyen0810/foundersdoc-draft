import type { PdfText } from "./boxes";

/**
 * 0349 (Lam: "better if the system can identify whether the first signer signed, and the user can
 * choose in case the system is wrong"): does an uploaded document already carry a signature?
 * What the PDF has is read in the browser (images, ink / stamp notes, signed signature fields);
 * this decides which of them look like a signature: notes and signed fields always, an image when
 * it is signature-sized and sits on or just above a signature line ("Signature", "For and on behalf
 * of", "Director", a blank line …), so a logo at the top of the page doesn't count.
 * Only a hint: the person making the link always chooses.
 */

export interface Mark {
  page: number;
  /** page fractions from the top left */
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "image" | "ink" | "stamp" | "signed-field";
}

export interface SignedHint {
  page: number;
  kind: Mark["kind"];
  /** the line it sits on, e.g. "For and on behalf of" */
  near: string | null;
}

const LABEL =
  /signature|signed|behalf|director|authori[sz]ed|signatory|^name:?$|^by:?$|^_{5,}$/i;

export function signedHints(marks: Mark[], texts: PdfText[]): SignedHint[] {
  const out: SignedHint[] = [];
  for (const m of marks) {
    if (m.kind !== "image") {
      out.push({ page: m.page, kind: m.kind, near: null });
      continue;
    }
    /* signature-sized: not a full-width banner or a tiny icon */
    if (m.w < 0.04 || m.w > 0.5 || m.h < 0.012 || m.h > 0.2) continue;
    const bottom = m.y + m.h;
    /* the line under it: a blank line it sits on (and overlaps, left to right), or a label just below it
       ("FOR AND ON BEHALF OF", "Signature:"); a logo above a "Date: ____" line is too far up to count */
    const label = texts
      .filter((t) => t.page === m.page && LABEL.test(t.str.trim()))
      .filter((t) => {
        const gap = t.y - bottom;
        if (/^_+$/.test(t.str.trim()))
          return (
            gap >= -0.02 && gap <= 0.015 && m.x < t.x + t.w && m.x + m.w > t.x
          );
        return (
          gap >= -0.03 &&
          gap <= 0.03 &&
          t.x < m.x + m.w + 0.05 &&
          t.x + t.w > m.x - 0.25
        );
      })
      .sort((a, b) => Math.abs(a.y - bottom) - Math.abs(b.y - bottom))[0];
    if (label)
      out.push({
        page: m.page,
        kind: "image",
        near:
          /^_+$/.test(label.str.trim()) || label.str.trim().length < 10
            ? "a signature line"
            : label.str.trim(),
      });
  }
  return out;
}

/** "a signature on page 5 (near "FOR AND ON BEHALF OF")" for the dashboard */
export function hintText(h: SignedHint[]): string | null {
  if (!h.length) return null;
  const first = h[0];
  const what =
    first.kind === "signed-field"
      ? "a signed signature field"
      : first.kind === "image"
        ? "a signature"
        : "handwriting";
  const where = `page ${first.page}${first.near ? `, by "${first.near}"` : ""}`;
  return h.length > 1
    ? `${what} on ${where}, and ${h.length - 1} more`
    : `${what} on ${where}`;
}
