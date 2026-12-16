import { NextRequest, NextResponse } from "next/server";
import { siteUrl } from "@/lib/billing/stripe";
import { adminEmail } from "@/lib/sign/http";
import { wordMsFinish } from "@/lib/sign/word-exact";

/** GET /api/fd-sign/word-ms/callback (0405): Microsoft sends the admin back here after signing in. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const o = siteUrl(req.nextUrl.origin);
  const back = (msg: string) => {
    const res = NextResponse.redirect(`${o}/admin/sign/word?ms=${encodeURIComponent(msg)}`, 303);
    res.cookies.delete({ name: "fd_word_ms", path: "/api/fd-sign/word-ms" });
    return res;
  };
  if (!(await adminEmail())) return back("Only Founders Doc admins can connect Microsoft.");
  const q = req.nextUrl.searchParams;
  if (q.get("error")) return back(`Microsoft said: ${(q.get("error_description") ?? q.get("error") ?? "").slice(0, 200)}`);
  try {
    const account = await wordMsFinish(q.get("code") ?? "", q.get("state") ?? "", req.cookies.get("fd_word_ms")?.value ?? "", o);
    return back(`ok:${account}`);
  } catch (e) {
    return back(e instanceof Error ? e.message : "Could not connect.");
  }
}
