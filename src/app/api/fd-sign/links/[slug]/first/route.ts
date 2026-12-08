import { NextRequest, NextResponse } from "next/server";
import { adminEmail, who } from "@/lib/sign/http";
import { signAccount } from "@/lib/sign/account";
import { canEdit } from "@/lib/sign/links";
import { linkStore } from "@/lib/sign/links-store";
import {
  cancelFirst,
  checkFirst,
  firstLink,
  sendFirst,
} from "@/lib/sign/link-first";
import { signStore } from "@/lib/sign/store";

/**
 * 0353: the person who signs a link once first (its owner; Founders Doc admins for the Founders Doc ones).
 *   POST { send?: true } → { url } a fresh private signing link for them, to copy into Slack or WhatsApp
 *        (their emailed link stops working); with send, or when their request was cancelled or has expired,
 *        a new request is emailed to them → { url, emailed }.  { live: true } when they have already signed.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const me = await signAccount();
  if (!me) return fail("Please sign in.", 401);
  const links = linkStore();
  const store = signStore();
  if (!links || store === "no-secret-key")
    return fail("Signing links can't be read yet.", 503);
  const found = await links.get((await ctx.params).slug).catch(() => null);
  if (!found || !canEdit(found, me, !!(await adminEmail())))
    return fail("That link doesn't exist.", 404);
  const link = await checkFirst(found).catch(() => found);
  if (link.first.mode !== "invite") return NextResponse.json({ live: true });
  const body = (await req.json().catch(() => ({}))) as { send?: unknown };

  const env = link.first.envelopeId
    ? await store.envelope(link.first.envelopeId).catch(() => null)
    : null;
  const open = env?.status === "sent";
  try {
    if (open && body.send !== true) {
      const url = await firstLink(link, req.nextUrl.origin, who(req));
      if (url) return NextResponse.json({ url });
    }
    /* no open request (cancelled, expired or never sent), or asked to email it again */
    const original = await links.pdf(link.slug);
    if (!original) return fail("The link's document could not be read.", 500);
    if (open && link.first.envelopeId) {
      await cancelFirst(link.first.envelopeId, who(req), me.email);
    }
    const sent = await sendFirst(link, original, req.nextUrl.origin, who(req));
    if (!sent) return fail("The request could not be made.", 500);
    await links.setFirstEnvelope(link.slug, sent.envelopeId);
    return NextResponse.json({ url: sent.url, emailed: link.first.email });
  } catch (e) {
    const status =
      e &&
      typeof e === "object" &&
      "status" in e &&
      typeof e.status === "number"
        ? e.status
        : 500;
    return fail(
      e instanceof Error && e.message ? e.message : "Please try again.",
      status,
    );
  }
}
