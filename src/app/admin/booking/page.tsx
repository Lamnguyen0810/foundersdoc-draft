import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canManage } from "@/lib/booking/admin";
import { outlookReady } from "@/lib/booking/outlook";
import { needStore, previewSent } from "@/lib/booking/server";
import { isPreview } from "@/lib/booking/store";
import { isStripeConfigured, stripeMode } from "@/lib/billing/stripe";
import BookingAdmin from "./BookingAdmin";
import "../../book/book.css";

/**
 * /admin/booking (0393): FD Booking for the team. The calls booked (cancel, refund), the calls on offer (length,
 * price, notice), the hours and days off, the video link, and the Outlook calendar. Founders Doc admins only.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "FD Booking · Admin", robots: { index: false, follow: false } };

async function load() {
  const store = needStore();
  const now = Date.now();
  const [settings, types, bookings] = await Promise.all([store.settings(), store.types(), store.list(now - 14 * 86_400_000)]);
  return { settings, types, bookings, now };
}

export default async function BookingAdminPage({ searchParams }: { searchParams: Promise<{ outlook?: string }> }) {
  if (!(await canManage())) notFound();
  const { settings, types, bookings, now } = await load();
  const { ms_token_enc, ...safe } = settings;
  const sp = await searchParams;
  return (
    <BookingAdmin
      settings={{ ...safe, connected: Boolean(ms_token_enc) }}
      types={types}
      now={now}
      bookings={bookings.filter((b) => b.status !== "expired")}
      outlook={{ ready: outlookReady(), message: sp.outlook ?? "" }}
      stripe={isStripeConfigured() ? stripeMode() : "unset"}
      slack={Boolean(process.env.BOOKING_SLACK_CHANNEL?.trim())}
      preview={isPreview() ? previewSent().slice(0, 20) : null}
    />
  );
}
