import { NextRequest, NextResponse } from "next/server";
import { adminEmail } from "@/lib/sign/http";
import { linkStore } from "@/lib/sign/links-store";

/** GET /api/fd-sign/links/<slug>/file — 0348: a link's document as uploaded (no signatures on it), to edit its boxes. Admins only. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  if (!(await adminEmail()))
    return NextResponse.json(
      { error: "Founders Doc admins only." },
      { status: 403 },
    );
  const store = linkStore();
  const bytes = store
    ? await store.pdf((await ctx.params).slug).catch(() => null)
    : null;
  if (!bytes)
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  return new NextResponse(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" },
  });
}
