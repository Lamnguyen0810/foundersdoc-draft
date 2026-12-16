import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * 0382: "ask who they are first" on an FD Sign link. Once a visitor has given their name and email, their
 * browser holds a pass for that one link, so the document can be previewed and the page does not ask again.
 * The pass is the link's address and an expiry time, signed with a secret only the server has. It holds
 * nothing about the person. Pure but for the secret, so it can be tested.
 */

export const VIEW_HOURS = 12;
export const viewCookie = (slug: string) => `fd_lv_${slug.replace(/[^a-z0-9-]/gi, "").slice(0, 60)}`;

const sign = (secret: string, slug: string, exp: number) => createHmac("sha256", secret).update(`fd-sign-link-view|${slug}|${exp}`).digest("base64url");

export function makePass(secret: string, slug: string, now = Date.now()): { value: string; maxAge: number } {
  const exp = Math.floor(now / 1000) + VIEW_HOURS * 3600;
  return { value: `${exp}.${sign(secret, slug, exp)}`, maxAge: VIEW_HOURS * 3600 };
}

export function passOk(secret: string, slug: string, value: string | null | undefined, now = Date.now()): boolean {
  const [e, sig] = String(value ?? "").split(".");
  const exp = Number(e);
  if (!sig || !Number.isInteger(exp) || exp * 1000 < now || exp * 1000 > now + (VIEW_HOURS + 1) * 3_600_000) return false;
  const want = Buffer.from(sign(secret, slug, exp));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

/* The secret: its own setting if there is one, else made from the server's database key (never the key itself), else one made up for this run (local preview). */
const g = globalThis as unknown as { __fdLinkViewKey?: string };
export function viewSecret(): string {
  const own = process.env.SIGN_LINK_VIEW_SECRET?.trim();
  if (own) return own;
  const base = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (base) return createHmac("sha256", base).update("fd-sign-link-view-secret").digest("hex");
  return (g.__fdLinkViewKey ??= createHmac("sha256", `${Math.random()}${Date.now()}`).update("local").digest("hex"));
}

/**
 * 0397 (Rachel, 17 Dec 2026: who keeps opening our LOE?): "someone opened" is posted once per browser. The page
 * sets this cookie the first time it shows; a browser that has it (the same person coming back to a tab they left
 * open, or reopening the link) is not posted again for 30 days. Not secret: at worst a visitor hides their own
 * repeat visits. Signing, and "asks who first", still post as before.
 */
export const OPENED_DAYS = 30;
export const openedCookie = (slug: string) => `fd_lo_${slug.replace(/[^a-z0-9-]/gi, "").slice(0, 60)}`;
export const openedBefore = (value: string | null | undefined) => value === "1";
