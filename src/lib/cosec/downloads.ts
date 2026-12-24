/**
 * 0442 (Rachel, 24 Dec 2026): "view only with a full preview. then if they want to download ... we can charge them
 * like 2 dollars". What a login may do with a file on a Cosec dashboard. Pure, so it can be tested.
 *
 *   - The Founders Doc team, and the owner of a dashboard they keep themselves: open and download, free, as before.
 *   - A client's own login on a file Founders Doc keeps (every FD Cosec client):
 *       COSEC_CLIENT_FILES off           -> "soon" (nothing opens yet, as before)
 *       COSEC_CLIENT_FILES on, paid off  -> download free (as 0434)
 *       both on                          -> preview free; download once paid (S$2 a document, once per company)
 *
 * Switches (Vercel): COSEC_CLIENT_FILES=on, COSEC_PAID_DOWNLOADS=on, COSEC_DOWNLOAD_PRICE_CENTS (default 200).
 */

export type FileRule = "free" | "soon" | "preview-or-pay" | "download";

export const on = (v: string | undefined) => (v ?? "").trim().toLowerCase() === "on";

/** the price of one download, in cents (Singapore dollars); 200 unless set; never below S$0.50 (Stripe's least) or above S$50 */
export function downloadPrice(env: string | undefined): number {
  const n = Math.round(Number((env ?? "").trim()));
  if (!Number.isFinite(n) || n <= 0) return 200;
  return Math.min(5000, Math.max(50, n));
}

export const priceLabel = (cents: number) => `S$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

export function fileRule(x: { team: boolean; selfOwner: boolean; clientFiles: boolean; paidDownloads: boolean; paid: boolean }): FileRule {
  if (x.team || x.selfOwner) return "free";
  if (!x.clientFiles) return "soon";
  if (!x.paidDownloads) return "download";
  return x.paid ? "download" : "preview-or-pay";
}

/** files shown in the dashboard's preview: PDFs (drawn page by page) and pictures */
export function previewKind(path: string): "pdf" | "image" | null {
  const ext = (path.split(".").pop() ?? "").toLowerCase();
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image";
  return null;
}

/** the name a client sees for a stored file: "<slug>/<id>/<n>-Form 45.pdf" -> "Form 45.pdf" */
export const fileName = (path: string) => (path.split("/").pop() ?? "document").replace(/^\d+-/, "");
