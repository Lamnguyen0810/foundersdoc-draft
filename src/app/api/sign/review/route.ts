import { NextRequest, NextResponse } from "next/server";
import { signStore } from "@/lib/sign/store";
import { hashToken, isTokenShape, orderOf } from "@/lib/sign/service";
import { approvesOnly } from "@/lib/sign/order";
import { isReviewer, reviewFile } from "@/lib/sign/esop-review";

/**
 * GET /api/sign/review?t=<token>&d=<document id> (0332): one of the holders' documents from the ESOP
 * dashboard (Letter of Grant, earlier Option Certificates), opened from Founders Doc's approval page.
 * Only for a link whose person only approves, at a Founders Doc approver address (FD_REVIEW_EMAILS),
 * and only a document of a holder whose certificate is on that link. Read-only.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const store = signStore();
  if (store === "no-secret-key") return NextResponse.json({ error: "Not available." }, { status: 503 });
  const q = req.nextUrl.searchParams;
  const token = q.get("t") ?? "";
  const docId = q.get("d") ?? "";
  if (!isTokenShape(token)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const mine = await store.signersByToken(hashToken(token));
  const holderIds: string[] = [];
  for (const me of mine) {
    if (!isReviewer(me.email)) continue;
    const all = await store.signers(me.envelope_id);
    if (!approvesOnly(await orderOf(store, me.envelope_id, all.length), me.position)) continue;
    const env = await store.envelope(me.envelope_id);
    if (env?.esop_holder_id && env.status !== "voided") holderIds.push(env.esop_holder_id);
  }
  const f = holderIds.length ? await reviewFile(docId, holderIds).catch(() => null) : null;
  if (!f) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const ext = (f.fileName.split(".").pop() ?? "").toLowerCase();
  const type = ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : /^jpe?g$/.test(ext) ? "image/jpeg" : "application/octet-stream";
  return new NextResponse(Buffer.from(f.bytes), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `inline; filename="${f.fileName.replace(/[^\w .()-]+/g, "_").slice(0, 120)}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
