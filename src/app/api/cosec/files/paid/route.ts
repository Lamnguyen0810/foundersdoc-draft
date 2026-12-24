/**
 * /api/cosec/files/paid (0442): Stripe sends the client back here after paying for a download. The payment is
 * checked with Stripe (the webhook does the same; both are safe twice), then the file downloads.
 */

import { NextRequest } from "next/server";
import { confirmDownload } from "@/lib/cosec/downloads-server";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("session_id") ?? "";
  const done = await confirmDownload(id).catch((e) => {
    console.error("[cosec downloads] confirm failed:", e);
    return null;
  });
  if (!done) {
    return new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Payment not confirmed yet</title></head><body style="font:15px/1.6 Inter,Arial,sans-serif;max-width:460px;margin:60px auto;padding:0 24px"><b>Your payment is not confirmed yet.</b><p>If you were charged, the download opens from your dashboard in a minute or two. If not, please reply to our email and we will send you the document.</p></body></html>`,
      { status: 202, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
    );
  }
  return Response.redirect(new URL(`/api/cosec/files?path=${encodeURIComponent(done.path)}`, req.nextUrl.origin), 303);
}
