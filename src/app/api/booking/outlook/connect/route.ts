import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { canManage } from "@/lib/booking/admin";
import { connectUrl } from "@/lib/booking/outlook";
import { origin } from "../../common";

/** GET /api/booking/outlook/connect (0393): an admin signs in to the Outlook calendar that takes the calls. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!(await canManage())) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const o = origin(req.nextUrl.origin);
  try {
    const nonce = randomBytes(16).toString("base64url");
    const res = NextResponse.redirect(connectUrl(o, nonce), 303);
    res.cookies.set("fd_booking_ms", nonce, { httpOnly: true, secure: o.startsWith("https"), sameSite: "lax", path: "/api/booking/outlook", maxAge: 20 * 60 });
    return res;
  } catch (e) {
    return NextResponse.redirect(`${o}/admin/booking?outlook=${encodeURIComponent(e instanceof Error ? e.message : "Could not start.")}`, 303);
  }
}
