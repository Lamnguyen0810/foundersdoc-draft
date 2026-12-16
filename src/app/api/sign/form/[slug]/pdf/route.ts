import { NextRequest, NextResponse } from "next/server";
import { linkPdf, resolveLink } from "@/lib/sign/form-pdf";
import { asksWho, isFdLink, passOk, readWho, viewCookie, viewSecret, whoCookie } from "@/lib/sign/link-view";
import { getUser } from "@/lib/supabase/server";

/**
 * GET /api/sign/form/<slug>/pdf — public (0348): the document behind an FD Sign link, as people
 * will sign it (Founders Doc's signature already on it), for "Preview" before they start.
 * 0382: on a link that asks who they are first, only after they have said.
 * 0397: every Founders Doc link asks; this device remembers who (lib/sign/link-view.ts), and a team member
 * signed in to FD AI is not asked.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const origin = req.nextUrl.origin;
  const found = await resolveLink((await ctx.params).slug).catch(
    () => null,
  );
  if (!found || found === "paused" || found === "waiting")
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  /* 0382: a link that asks who they are first shows its document only to a browser that has said. Anyone else is sent to the link's own page, which asks. */
  if (asksWho(found.link) && !(await saidWho(req, found.link)))
    return NextResponse.redirect(new URL(`/sign/form/${encodeURIComponent(found.link.slug)}`, origin), 303);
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

async function saidWho(req: NextRequest, link: Parameters<typeof whoCookie>[0]): Promise<boolean> {
  if (readWho(viewSecret(), link, req.cookies.get(whoCookie(link))?.value)) return true;
  if (!isFdLink(link) && passOk(viewSecret(), link.slug, req.cookies.get(viewCookie(link.slug))?.value)) return true;
  if (!req.cookies.getAll().some((c) => /^sb-.+-auth-token/.test(c.name))) return false;
  return Boolean((await getUser().catch(() => null))?.email);
}
