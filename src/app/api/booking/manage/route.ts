import { NextRequest, NextResponse } from "next/server";
import { cancel, reschedule } from "@/lib/booking/server";
import { fail, origin } from "../common";

/** POST /api/booking/manage { t, action: "move", start } | { t, action: "cancel" } (0393). The link in the booker's
 *  email is the only key; changes stop 1 Business Day before the call. */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json().catch(() => ({}))) as { t?: string; action?: string; start?: string };
    const o = origin(req.nextUrl.origin);
    if (b.action === "move") {
      const x = await reschedule(String(b.t ?? ""), String(b.start ?? ""), o);
      return NextResponse.json({ ok: true, start: x.start_at, end: x.end_at });
    }
    if (b.action === "cancel") {
      await cancel(String(b.t ?? ""), o);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  } catch (e) {
    return fail(e);
  }
}
