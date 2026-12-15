import "server-only";
import { isAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { type BookingSettings, type BookingType, EMAIL, parseHours } from "./core";
import { BookingError, adminCancel, adminRefund, needStore } from "./server";
import { disconnect } from "./outlook";

/**
 * The team's side of FD Booking (0393): hours, days off, calls, and each booking (cancel, refund). Founders Doc
 * admins only; on a machine with no database (local preview) anyone, as the other previews.
 */

export async function canManage(): Promise<boolean> {
  return !isSupabaseConfigured() || (await isAdmin());
}

const num = (v: unknown, lo: number, hi: number, what: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new BookingError(`${what}: a whole number from ${lo} to ${hi}.`);
  return n;
};

export async function adminAction(b: Record<string, unknown>, origin: string): Promise<unknown> {
  const store = needStore();
  switch (b.action) {
    case "settings": {
      const hours = parseHours((b.hours ?? {}) as Record<string, string>);
      if (typeof hours === "string") throw new BookingError(hours);
      const days_off = String(b.days_off ?? "")
        .split(/[\s,]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      for (const d of days_off) if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) throw new BookingError(`Days off: write each date like 2026-12-25 (${d}).`);
      const reminder_hours = String(b.reminder_hours ?? "")
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((x) => num(x, 1, 168, "Reminders"));
      const video = (["teams", "link", "later"] as const).find((v) => v === b.video) ?? "later";
      const video_link = String(b.video_link ?? "").trim();
      if (video === "link" && !/^https:\/\/\S+$/.test(video_link)) throw new BookingError("Video link: paste the full https:// link of the meeting room.");
      const notify = String(b.notify_email ?? "").trim().toLowerCase();
      if (notify && !EMAIL.test(notify)) throw new BookingError("Notice email: a valid email address, or leave it empty.");
      const patch: Partial<BookingSettings> = {
        hours,
        days_off: [...new Set(days_off)].sort(),
        days_ahead: num(b.days_ahead, 1, 365, "Days ahead"),
        step_minutes: [15, 30, 60].includes(Number(b.step_minutes)) ? Number(b.step_minutes) : 30,
        host_name: String(b.host_name ?? "").trim().slice(0, 80) || "Founders Doc",
        notify_email: notify || null,
        video,
        video_link: video_link || null,
        pay_first: b.pay_first !== false,
        reminder_hours: [...new Set(reminder_hours)].sort((x, y) => y - x),
      };
      await store.saveSettings(patch);
      return { ok: true };
    }
    case "type": {
      const id = String(b.id ?? "");
      const t = (await store.types()).find((x) => x.id === id);
      if (!t) throw new BookingError("This call no longer exists.", 404);
      const price = Number(String(b.price ?? "").replace(/[^0-9.]/g, ""));
      if (!Number.isFinite(price) || price < 0 || price > 100000) throw new BookingError("Price: a number, e.g. 300.");
      const name = String(b.name ?? "").trim().slice(0, 80);
      if (!name) throw new BookingError("Give the call a name.");
      const patch: Partial<BookingType> = {
        name,
        minutes: num(b.minutes, 5, 480, "Length"),
        price_cents: Math.round(price * 100),
        notice_hours: num(b.notice_hours, 0, 720, "Notice"),
        buffer_minutes: num(b.buffer_minutes, 0, 240, "Gap after"),
        active: b.active !== false,
      };
      await store.saveType(id, patch);
      return { ok: true };
    }
    case "cancel":
      return { ok: true, booking: await adminCancel(String(b.id ?? ""), origin) };
    case "refund":
      return { ok: true, booking: await adminRefund(String(b.id ?? "")) };
    case "disconnect":
      await disconnect(store);
      return { ok: true };
    default:
      throw new BookingError("Bad request.");
  }
}
