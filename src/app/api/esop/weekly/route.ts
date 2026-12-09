import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { weeklyUpdates } from "@/lib/esop/weekly";

/**
 * 0357: GET /api/esop/weekly, Fridays 04:00 UTC = 12pm Singapore (vercel.json), with
 * `Authorization: Bearer <CRON_SECRET>`: the weekly signing update to each ESOP company with an
 * Option Certificate still open (lib/esop/weekly.ts). ?dry=1 sends nothing and returns who would get
 * it, how many are open, and the email (for a check before Friday).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  const supplied = req.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!authorised(req))
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  const dry = req.nextUrl.searchParams.get("dry") === "1";
  const res = await weeklyUpdates(req.nextUrl.origin, dry);
  return NextResponse.json({ ok: true, dry, companies: res });
}
