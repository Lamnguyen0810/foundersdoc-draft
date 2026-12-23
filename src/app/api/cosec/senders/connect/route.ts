import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { siteUrl } from "@/lib/billing/stripe";
import { SendError, connectUrl } from "@/lib/cosec/sender-server";
import { teamLogin } from "../team";

/**
 * GET /api/cosec/senders/connect?sender=<id> (0433, team only): off to Microsoft, where the holder of the
 * profile's mailbox signs in themselves. A nonce cookie makes sure the same browser finishes it.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = siteUrl(req.nextUrl.origin);
  const back = (q: string) => NextResponse.redirect(`${origin}/cosec/sending?${q}`, 303);
  const me = await teamLogin();
  if (!me) return back("err=team");
  const nonce = randomBytes(16).toString("base64url");
  try {
    const res = NextResponse.redirect(await connectUrl(req.nextUrl.searchParams.get("sender") ?? "", nonce, origin, me), 303);
    res.cookies.set("cs_ms_n", nonce, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/cosec/senders", maxAge: 20 * 60 });
    return res;
  } catch (e) {
    return back(`err=${encodeURIComponent(e instanceof SendError ? e.message : "Could not start the sign-in.")}`);
  }
}
