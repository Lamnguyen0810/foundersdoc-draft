import { NextRequest, NextResponse } from "next/server";
import { AgmError, submitAgmAnswer } from "@/lib/cosec/agm-method-server";

/**
 * POST /api/cosec/agm-answer (0429) {t, way, venue?, date?, time?, link?}: the answer from the private page in
 * the "How will the AGM be held?" email. No sign-in: the secret link is the key, checked against its hash.
 * Limited per address, and only the offered ways are accepted.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMIT = 20;
const WINDOW_MS = 60 * 60 * 1000;
const recent = new Map<string, number[]>();
function allowed(key: string): boolean {
  const now = Date.now();
  const list = (recent.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  recent.set(key, list);
  return list.length <= LIMIT;
}

export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (!allowed(ip)) return NextResponse.json({ error: "Too many tries. Please wait a while and try again." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    await submitAgmAnswer(b);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const err = e instanceof AgmError ? e : new AgmError("Could not save your answer. Please try again.", 500);
    return NextResponse.json({ error: err.message }, { status: err.status, headers: { "Cache-Control": "no-store" } });
  }
}
