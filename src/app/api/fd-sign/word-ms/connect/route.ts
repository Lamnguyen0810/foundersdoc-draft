import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { siteUrl } from "@/lib/billing/stripe";
import { adminEmail } from "@/lib/sign/http";
import { wordMsConnectUrl } from "@/lib/sign/word-exact";

/** GET /api/fd-sign/word-ms/connect (0405): an admin signs in to the Microsoft account that converts Word files. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!(await adminEmail())) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const o = siteUrl(req.nextUrl.origin);
  try {
    const nonce = randomBytes(16).toString("base64url");
    const res = NextResponse.redirect(wordMsConnectUrl(o, nonce), 303);
    res.cookies.set("fd_word_ms", nonce, { httpOnly: true, secure: o.startsWith("https"), sameSite: "lax", path: "/api/fd-sign/word-ms", maxAge: 20 * 60 });
    return res;
  } catch (e) {
    return NextResponse.redirect(`${o}/admin/sign/word?ms=${encodeURIComponent(e instanceof Error ? e.message : "Could not start.")}`, 303);
  }
}
