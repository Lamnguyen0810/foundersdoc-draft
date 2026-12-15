import { NextRequest, NextResponse } from "next/server";
import { canManage } from "@/lib/booking/admin";
import { finishConnect } from "@/lib/booking/outlook";
import { needStore } from "@/lib/booking/server";
import { origin } from "../../common";

/** GET /api/booking/outlook/callback (0393): Microsoft sends the admin back here after signing in. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const o = origin(req.nextUrl.origin);
  const back = (msg: string) => {
    const res = NextResponse.redirect(`${o}/admin/booking?outlook=${encodeURIComponent(msg)}`, 303);
    res.cookies.delete({ name: "fd_booking_ms", path: "/api/booking/outlook" });
    return res;
  };
  if (!(await canManage())) return back("Only Founders Doc admins can connect a calendar.");
  const q = req.nextUrl.searchParams;
  if (q.get("error")) return back(`Microsoft said: ${(q.get("error_description") ?? q.get("error") ?? "").slice(0, 200)}`);
  try {
    const account = await finishConnect(needStore(), q.get("code") ?? "", q.get("state") ?? "", req.cookies.get("fd_booking_ms")?.value ?? "", o);
    return back(`ok:${account}`);
  } catch (e) {
    return back(e instanceof Error ? e.message : "Could not connect.");
  }
}
