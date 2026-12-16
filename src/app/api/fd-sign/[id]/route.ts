import { NextRequest, NextResponse } from "next/server";
import { discardDraft, remind, sendDraft, voidEnvelope } from "@/lib/sign/service";
import { allowance, blockReason } from "@/lib/sign/allowance";
import { docEvents, docRow } from "@/lib/sign/mine";
import { who } from "@/lib/sign/http";
import { ctx, fail, UUID } from "../common";
import { cleanChannel, setWatchChannel, watchChannel } from "@/lib/sign/watch";

/**
 * GET  /api/fd-sign/<id> — one of my requests: people, progress, activity.
 * POST /api/fd-sign/<id> { action: "remind" | "cancel" | "move" | "send" | "discard" | "slack", folderId?, channel? }
 *   (0305: "send" sends a saved draft, "discard" throws one away; 0321: "slack" sets or clears the Slack channel for updates)
 * Only the account that sent it; anything else answers "Not found".
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

async function own(id: string) {
  const c = await ctx();
  if (c instanceof NextResponse) return c;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const o = await c.store.ownerOf(id);
  if (!o || o.owner_id !== c.me.id) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return { ...c, folderId: o.folder_id };
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const c = await own(id);
  if (c instanceof NextResponse) return c;
  try {
    const env = (await c.store.envelope(id))!;
    const signers = await c.store.signers(id);
    const [events, viewers, folders, slackChannel] = await Promise.all([docEvents(c.store, id, signers), c.store.viewers(id), c.store.folders(c.me.id), watchChannel(c.store, id)]);
    return NextResponse.json({
      doc: { ...docRow({ ...env, folder_id: c.folderId, signers }, c.me.email), message: env.message, sha256: env.original_sha256 },
      copies: viewers.map((v) => ({ email: v.email, sentAt: v.sent_at })),
      events,
      folders,
      slackChannel,
    });
  } catch (e) {
    return fail(e, "detail");
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const c = await own(id);
  if (c instanceof NextResponse) return c;
  const body = (await req.json().catch(() => ({}))) as { action?: unknown; folderId?: unknown; channel?: unknown };
  try {
    if (body.action === "remind") {
      const r = await remind(c.store, c.me.id, id, req.nextUrl.origin, who(req));
      return NextResponse.json({ ok: true, to: r.name, emailed: r.emailed });
    }
    if (body.action === "send") {
      const allow = await allowance(c.me, c.store);
      const blocked = blockReason(allow);
      if (blocked) return NextResponse.json({ error: blocked, upgrade: true, buy: allow.per === "free" || allow.per === "envelopes" }, { status: 429 });
      const links = await sendDraft(c.store, c.me.id, id, req.nextUrl.origin, who(req));
      return NextResponse.json({ ok: true, to: links.map((l) => l.name).join(", "), emailed: links.every((l) => l.emailed) });
    }
    if (body.action === "discard") {
      await discardDraft(c.store, c.me.id, id, who(req));
      return NextResponse.json({ ok: true });
    }
    if (body.action === "cancel") {
      const ok = await voidEnvelope(c.store, id, who(req), c.me.email);
      if (!ok) return NextResponse.json({ error: "Only an open request can be cancelled." }, { status: 409 });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "slack") {
      const ch = cleanChannel(body.channel);
      if (ch === "bad") return NextResponse.json({ error: "Paste the Slack channel ID (it starts with C, e.g. C0123ABCD45)." }, { status: 400 });
      await setWatchChannel(c.store, id, ch);
      return NextResponse.json({ ok: true, channel: ch });
    }
    if (body.action === "move") {
      const folderId = body.folderId === null || body.folderId === "" ? null : String(body.folderId ?? "");
      if (folderId && !UUID.test(folderId)) return NextResponse.json({ error: "Bad folder." }, { status: 400 });
      await c.store.setFolder(c.me.id, id, folderId);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (e) {
    if (e instanceof Error && e.message === "no folder") return NextResponse.json({ error: "That folder doesn't exist." }, { status: 400 });
    return fail(e, "action");
  }
}
