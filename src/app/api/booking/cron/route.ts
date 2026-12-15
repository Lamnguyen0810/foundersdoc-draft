import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { hourly } from "@/lib/booking/server";
import { fail, origin } from "../common";

/** GET /api/booking/cron (0393), once an hour (vercel.json) with `Authorization: Bearer <CRON_SECRET>`: frees the
 *  times nobody paid for and sends the reminders that are due (24 hours and 1 hour before, as set on the admin page). */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  const supplied = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!authorised(req)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  try {
    return NextResponse.json({ ok: true, ...(await hourly(origin(req.nextUrl.origin))) });
  } catch (e) {
    return fail(e);
  }
}
