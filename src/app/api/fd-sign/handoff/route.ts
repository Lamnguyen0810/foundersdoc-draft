import { NextRequest, NextResponse } from "next/server";
import { signAccount } from "@/lib/sign/account";
import { HandoffError, claimHandoff, finishHandoff } from "@/lib/sign/handoff";

/**
 * POST /api/fd-sign/handoff (0409): the signed-in sender picks up the PDF from the Word add-in.
 * {"action":"claim","code"} → {name, url} (a 2-minute download address); {"action":"done","code"} deletes it.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = await signAccount();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { action?: string; code?: unknown };
  try {
    if (b.action === "claim") return NextResponse.json(await claimHandoff(b.code, user.id), { headers: { "Cache-Control": "no-store" } });
    if (b.action === "done") {
      await finishHandoff(b.code, user.id);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (e) {
    const he = e instanceof HandoffError ? e : null;
    if (!he) console.error("[fd-sign] handoff claim failed:", e);
    return NextResponse.json({ error: he?.message ?? "Something went wrong. Please try again." }, { status: he?.status ?? 500 });
  }
}
