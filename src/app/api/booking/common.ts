import { NextResponse } from "next/server";
import { BookingError } from "@/lib/booking/server";
import { siteUrl } from "@/lib/billing/stripe";

/** FD Booking's routes (0393): one way to answer an error, and the site's own address for links in emails. */
export function fail(e: unknown) {
  if (e instanceof BookingError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error("[booking]", e);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}
export const origin = (fallback: string) => siteUrl(fallback);
