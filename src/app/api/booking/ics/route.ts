import { NextRequest, NextResponse } from "next/server";
import { ics } from "@/lib/booking/server";
import { origin } from "../common";

/** GET /api/booking/ics?t=… (0393): the booked call as a calendar file ("Add to calendar" in the emails). */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const f = await ics(req.nextUrl.searchParams.get("t") ?? "", origin(req.nextUrl.origin)).catch(() => null);
  if (!f) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return new NextResponse(f.body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${f.name}"`, "Cache-Control": "no-store" } });
}
