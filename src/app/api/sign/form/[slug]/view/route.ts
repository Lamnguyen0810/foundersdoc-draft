import { NextRequest, NextResponse } from "next/server";
import { resolveLink } from "@/lib/sign/form-pdf";
import { readLinkDetails } from "@/lib/sign/links";
import { linkViewed } from "@/lib/sign/link-notify";
import { isBot, cleanMadeFor } from "@/lib/sign/link-who";
import { makePass, viewCookie, viewSecret } from "@/lib/sign/link-view";

/**
 * POST /api/sign/form/<slug>/view — public (0382). On a link that asks who they are first, the visitor
 * gives their name and email here. Their browser then holds a pass for this one link (12 hours), the
 * document can be previewed, and Slack says who is viewing it.
 *
 *   { name, email, ms, madeFor? }  →  { ok: true }
 *
 * Nothing is stored: the name and email go to the link's Slack channel (the email masked) and are asked
 * for again, already filled in, when they go on to sign. The email is confirmed by a code only at signing.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/* per server: enough to stop one visitor filling the Slack channel */
const hits = new Map<string, number[]>();
function tooMany(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const origin = req.nextUrl.origin;
  const found = await resolveLink((await ctx.params).slug, origin).catch(() => null);
  if (!found || found === "paused" || found === "waiting") return fail("This link is not available.", 404);
  const { link } = found;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const ua = req.headers.get("user-agent");
  /* a person takes more than a second and a half to type a name and an email; a script does not */
  const ms = Number(body.ms);
  if (isBot(ua) || (Number.isFinite(ms) && ms >= 0 && ms < 1500)) return fail("Please try again.", 400);
  const read = readLinkDetails({ name: body.name, email: body.email }, false);
  if ("error" in read) return fail(read.error, 400);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "?";
  if (tooMany(`${link.slug}:${ip}`, 6, 3_600_000)) return fail("Too many tries. Please wait a while and try again.", 429);

  const pass = makePass(viewSecret(), link.slug);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(viewCookie(link.slug), pass.value, { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https://"), path: "/", maxAge: pass.maxAge });
  /* Only a link that asks gets a line: on any other link this route is not used by the page. */
  if (link.askFirst)
    await linkViewed(link, { name: read.details.name, email: read.details.email }, ua, {
      country: req.headers.get("x-vercel-ip-country"),
      madeFor: cleanMadeFor(body.madeFor),
    });
  return res;
}
