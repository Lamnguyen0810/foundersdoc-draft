import { NextRequest, NextResponse } from "next/server";
import { adminEmail } from "@/lib/sign/http";
import { linkStore } from "@/lib/sign/links-store";

/**
 * 0348: one FD Sign link (Founders Doc admins only).
 *   GET   → the link's settings and boxes (to edit it)
 *   PATCH { active: boolean } → pause it, or switch it back on
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  if (!(await adminEmail())) return fail("Founders Doc admins only.", 403);
  const store = linkStore();
  if (!store) return fail("FD Sign links can't be read yet.", 503);
  const link = await store.get((await ctx.params).slug).catch(() => null);
  if (!link) return fail("That link doesn't exist.", 404);
  return NextResponse.json({ link });
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const by = await adminEmail();
  if (!by) return fail("Founders Doc admins only.", 403);
  const store = linkStore();
  if (!store) return fail("FD Sign links can't be changed yet.", 503);
  const body = (await req.json().catch(() => ({}))) as { active?: unknown };
  if (typeof body.active !== "boolean")
    return fail("Say whether the link is on or off.", 400);
  const ok = await store.setActive((await ctx.params).slug, body.active, by);
  return ok
    ? NextResponse.json({ ok: true })
    : fail("That link doesn't exist.", 404);
}
