import { NextRequest, NextResponse } from "next/server";
import { release } from "@/lib/booking/server";
import { origin } from "../common";

/** GET /api/booking/release?t=… (0393): Stripe's "back" link. The time held for them is freed at once. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const o = origin(req.nextUrl.origin);
  const slug = await release(req.nextUrl.searchParams.get("t") ?? "").catch(() => null);
  return NextResponse.redirect(`${o}/book${slug ? `/${slug}` : ""}?unpaid=1`, 303);
}
