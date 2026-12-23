import { NextRequest, NextResponse } from "next/server";
import { siteUrl } from "@/lib/billing/stripe";
import { SendError, finishConnect } from "@/lib/cosec/sender-server";
import { teamNotice } from "@/lib/sign/slack";
import { cosecChannel } from "@/lib/cosec/access";
import { teamLogin } from "../team";

/** GET /api/cosec/senders/callback (0433): Microsoft sends the mailbox's holder back here; the token is kept, encrypted. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = siteUrl(req.nextUrl.origin);
  const q = req.nextUrl.searchParams;
  const back = (extra: string) => {
    const res = NextResponse.redirect(`${origin}/cosec/sending?${extra}`, 303);
    res.cookies.set("cs_ms_n", "", { path: "/api/cosec/senders", maxAge: 0 });
    return res;
  };
  if (!(await teamLogin())) return back("err=team");
  const error = q.get("error");
  if (error) return back(`err=${encodeURIComponent(error === "access_denied" ? "The sign-in was cancelled." : "Microsoft did not allow the connection. The mailbox's company may need its admin to approve the app once.")}`);
  try {
    const address = await finishConnect(q.get("state"), req.cookies.get("cs_ms_n")?.value, q.get("code"), origin);
    await teamNotice(`📨 Cosec: the sending mailbox ${address} is connected. AGM emails can now be sent from the dashboard after approval.`, cosecChannel()).catch(() => false);
    return back("connected=1");
  } catch (e) {
    if (!(e instanceof SendError)) console.error("[cosec senders]", e);
    return back(`err=${encodeURIComponent(e instanceof SendError ? e.message : "Could not finish the connection.")}`);
  }
}
