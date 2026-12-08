import { NextRequest, NextResponse } from "next/server";
import { linkPdf, resolveLink } from "@/lib/sign/form-pdf";

/**
 * GET /api/sign/form/<slug>/pdf — public (0348): the document behind an FD Sign link, as people
 * will sign it (Founders Doc's signature already on it), for "Preview" before they start.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const origin = req.nextUrl.origin;
  const found = await resolveLink((await ctx.params).slug, origin).catch(
    () => null,
  );
  if (!found || found === "paused" || found === "waiting")
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const bytes = await linkPdf(found.link, found.original, origin);
  const name =
    (found.link.title.replace(/[^\w .()&,–-]+/g, "").trim() || "document") +
    ".pdf";
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name.replace(/[^\x20-\x7e]|"/g, "-")}"`,
      "Cache-Control": "private, max-age=60",
      "X-Robots-Tag": "noindex",
    },
  });
}
