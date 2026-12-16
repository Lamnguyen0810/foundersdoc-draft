import { NextRequest, NextResponse } from "next/server";
import { adminEmail } from "@/lib/sign/http";
import { wordMsDisconnect, wordMsStatus, wordMsTest } from "@/lib/sign/word-exact";
import { sampleDocx } from "@/lib/sign/word-sample";

/** POST /api/fd-sign/word-ms (0405): {action:"test"} converts a made-up sample; {action:"disconnect"}. Admins only. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!(await adminEmail())) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as { action?: string };
  if (b.action === "disconnect") {
    await wordMsDisconnect();
    return NextResponse.json({ ok: true, status: await wordMsStatus() });
  }
  if (b.action === "test") {
    const message = await wordMsTest(await sampleDocx());
    return NextResponse.json({ ok: message.startsWith("ok:"), message, status: await wordMsStatus() });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
