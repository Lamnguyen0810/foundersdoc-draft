import { NextRequest, NextResponse } from "next/server";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { HandoffError, createHandoff } from "@/lib/sign/handoff";

/**
 * POST /api/word-addin/handoff (0409): the FD Sign Word add-in asks for a one-time code and a signed
 * address to upload the PDF that Word made. No account here (the add-in runs inside Word); the code
 * is only usable by a signed-in FD Sign sender, once, within 15 minutes. Body: {"name": "<Word file>"}.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isAdminClientConfigured()) return NextResponse.json({ error: "FD Sign is not set up here." }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { name?: unknown };
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
  try {
    return NextResponse.json(await createHandoff(b.name, ip), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const he = e instanceof HandoffError ? e : null;
    if (!he) console.error("[word-addin] handoff failed:", e);
    return NextResponse.json({ error: he?.message ?? "Something went wrong. Please try again." }, { status: he?.status ?? 500 });
  }
}
