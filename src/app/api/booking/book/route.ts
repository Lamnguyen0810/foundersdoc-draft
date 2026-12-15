import { NextRequest, NextResponse } from "next/server";
import { book } from "@/lib/booking/server";
import { fail, origin } from "../common";

/** POST /api/booking/book { type, start, name, email, company, queries } (0393) → { pay: Stripe's page } or { done }.
 *  Public. The time is checked again here, under a lock, and the price comes from the call, not from the browser. */
export const dynamic = "force-dynamic";

const last = new Map<string, number>();

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const now = Date.now();
    if ((last.get(ip) ?? 0) > now - 3000) return NextResponse.json({ error: "One moment, please." }, { status: 429 });
    last.set(ip, now);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return NextResponse.json(await book(body, origin(req.nextUrl.origin)));
  } catch (e) {
    return fail(e);
  }
}
