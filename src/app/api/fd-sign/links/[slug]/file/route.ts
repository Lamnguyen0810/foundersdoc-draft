import { NextRequest, NextResponse } from "next/server";
import { adminEmail } from "@/lib/sign/http";
import { signAccount } from "@/lib/sign/account";
import { canEdit } from "@/lib/sign/links";
import { linkStore } from "@/lib/sign/links-store";

/** GET /api/fd-sign/links/<slug>/file — 0348 · 0349: a link's document as uploaded, to edit its boxes. Its owner only. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const slug = (await ctx.params).slug;
  const me = await signAccount();
  const store = linkStore();
  const link = me && store ? await store.get(slug).catch(() => null) : null;
  if (!link || !store || !canEdit(link, me, !!(await adminEmail())))
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const bytes = await store.pdf(slug).catch(() => null);
  if (!bytes)
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  return new NextResponse(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" },
  });
}
