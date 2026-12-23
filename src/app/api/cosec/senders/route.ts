import { NextRequest, NextResponse } from "next/server";
import { SendError, disconnectSender, listSenders, saveSender } from "@/lib/cosec/sender-server";
import { teamLogin } from "./team";

/**
 * /api/cosec/senders (0433): the sender profiles, for the team's Sending email page.
 *   GET                                    every profile (status only: a mailbox token never leaves the server)
 *   POST {action: "save", sender}          add or change a profile (once it has approvers, only they may)
 *   POST {action: "disconnect", id}        forget the profile's connected mailbox
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  const me = await teamLogin();
  if (!me) return fail("Team only.", 403);
  return NextResponse.json({ ...(await listSenders()), me }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const me = await teamLogin();
  if (!me) return fail("Team only.", 403);
  const b = (await req.json().catch(() => ({}))) as { action?: unknown; sender?: unknown; id?: unknown };
  try {
    if (b.action === "save") return NextResponse.json({ sender: await saveSender(b.sender, me) }, { headers: { "Cache-Control": "no-store" } });
    if (b.action === "disconnect" && typeof b.id === "string") {
      await disconnectSender(b.id, me);
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }
    return fail("Unknown action.", 400);
  } catch (e) {
    if (e instanceof SendError) return fail(e.message, e.status);
    console.error("[cosec senders]", e);
    return fail("That did not work. Please try again.", 500);
  }
}
