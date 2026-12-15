import { NextRequest, NextResponse } from "next/server";
import { freeTimes, readToken, todaySg } from "@/lib/booking/server";
import { bookingStore } from "@/lib/booking/store";
import { fail } from "../common";

/** GET /api/booking/slots?type=consult-30&from=2026-12-15&days=7 (0393): the free times, Singapore dates.
 *  &t=<booking link> when moving a booking: its own time does not count as busy. Public; shows no one's details. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams;
    const from = /^\d{4}-\d{2}-\d{2}$/.test(q.get("from") ?? "") ? q.get("from")! : todaySg();
    const except = q.get("t") ? (readToken(q.get("t")) ?? undefined) : undefined;
    const r = await freeTimes(q.get("type") ?? "", from < todaySg() ? todaySg() : from, Number(q.get("days") ?? 7) || 7, bookingStore() ?? undefined, except);
    return NextResponse.json({ days: r.days }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
