import { NextRequest, NextResponse } from "next/server";
import { adminEmail } from "@/lib/sign/http";
import { signAccount } from "@/lib/sign/account";
import { canEdit } from "@/lib/sign/links";
import { linkStore } from "@/lib/sign/links-store";
import { checkFirst } from "@/lib/sign/link-first";

/**
 * 0348 · 0349: one FD Sign link (its owner; Founders Doc admins for the Founders Doc ones).
 *   GET   → the link's settings and boxes (to edit it), and whether it has a drawn signature
 *   PATCH { active: boolean } → pause it, or switch it back on
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

async function mine(slug: string) {
  const me = await signAccount();
  if (!me) return { error: fail("Please sign in.", 401) };
  const store = linkStore();
  if (!store) return { error: fail("Signing links can't be read yet.", 503) };
  const found = await store.get(slug).catch(() => null);
  if (!found || !canEdit(found, me, !!(await adminEmail())))
    return { error: fail("That link doesn't exist.", 404) };
  /* 0353: their first signer may have signed since */
  const link =
    found.first.mode === "invite"
      ? await checkFirst(found).catch(() => found)
      : found;
  return { me, store, link };
}

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const m = await mine((await ctx.params).slug);
  if ("error" in m) return m.error;
  const drawn =
    m.link.first.mode === "once" &&
    !!(await m.store.signature(m.link.slug).catch(() => null));
  return NextResponse.json({
    link: { ...m.link, first: { ...m.link.first, drawn } },
  });
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const m = await mine((await ctx.params).slug);
  if ("error" in m) return m.error;
  const body = (await req.json().catch(() => ({}))) as { active?: unknown };
  if (typeof body.active !== "boolean")
    return fail("Say whether the link is on or off.", 400);
  const ok = await m.store.setActive(m.link.slug, body.active, m.me.email);
  return ok
    ? NextResponse.json({ ok: true })
    : fail("That link doesn't exist.", 404);
}
