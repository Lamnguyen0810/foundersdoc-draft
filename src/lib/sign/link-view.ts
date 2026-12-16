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
 * 0397 (Rachel, 17 Dec 2026: who keeps opening our LOE?): an "opened" line is posted at most once in 12 hours per
 * browser. The page sets this cookie when it shows; the same person reloading, or coming back to a tab they left
 * open, is not posted again until it runs out. Not secret: at worst a visitor hides their own repeat visits.
 */
export const OPENED_HOURS = 12;
export const openedCookie = (slug: string) => `fd_lo_${slug.replace(/[^a-z0-9-]/gi, "").slice(0, 60)}`;
export const openedBefore = (value: string | null | undefined) => value === "1";

/**
 * 0397 (Lam, 17 Dec 2026: "remember … if they use new device then need to ask detail again so all notification must
 * have the details"): a Founders Doc link always asks for a name and email before the document. This browser then
 * remembers them for 180 days, so the page does not ask again on this device and every Slack line names them.
 * A new device, another browser, a private window or cleared cookies asks again.
 *
 * Remembered by the browser, not the IP address: an office or a café shares one address between many people (they
 * would all be named as the first person), and a phone's address changes through the day (it would be asked again).
 *
 * The cookie is the name and email the visitor typed, signed with the server's secret so it cannot be edited or
 * made up, and only the server can read it (httpOnly). Nothing is kept on our side. Founders Doc's own links share
 * one cookie (asked once for all of them); another sender's link has its own, so what a visitor told one sender
 * is never passed to another.
 */
export const WHO_DAYS = 180;
type LinkLike = { slug: string; fromFd: boolean; owner: unknown | null };
export const isFdLink = (link: Pick<LinkLike, "fromFd" | "owner">) => link.fromFd || !link.owner;
/** Asks who they are before the document: every Founders Doc link, and other links set to ask. */
export const asksWho = (link: Pick<LinkLike, "fromFd" | "owner"> & { askFirst: boolean }) => link.askFirst || isFdLink(link);
const whoScope = (link: LinkLike) => (isFdLink(link) ? "fd" : `link:${link.slug}`);
export const whoCookie = (link: LinkLike) => (isFdLink(link) ? "fd_who" : `fd_who_${link.slug.replace(/[^a-z0-9-]/gi, "").slice(0, 60)}`);

const signWho = (secret: string, scope: string, body: string) => createHmac("sha256", secret).update(`fd-sign-link-who|${scope}|${body}`).digest("base64url");

export function makeWho(secret: string, link: LinkLike, d: { name: string; email: string }, now = Date.now()): { value: string; maxAge: number } {
  const x = Math.floor(now / 1000) + WHO_DAYS * 86_400;
  const body = Buffer.from(JSON.stringify({ n: d.name.slice(0, 120), e: d.email.trim().toLowerCase().slice(0, 200), x })).toString("base64url");
  return { value: `${body}.${signWho(secret, whoScope(link), body)}`, maxAge: WHO_DAYS * 86_400 };
}

export function readWho(secret: string, link: LinkLike, value: string | null | undefined, now = Date.now()): { name: string; email: string } | null {
  const [body, sig] = String(value ?? "").split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(signWho(secret, whoScope(link), body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const j = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { n?: unknown; e?: unknown; x?: unknown };
    if (typeof j.n !== "string" || typeof j.e !== "string" || typeof j.x !== "number") return null;
    if (j.x * 1000 < now || j.x * 1000 > now + (WHO_DAYS + 1) * 86_400_000) return null;
    if (!j.n.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(j.e)) return null;
    return { name: j.n.trim(), email: j.e };
  } catch {
    return null;
  }
}
