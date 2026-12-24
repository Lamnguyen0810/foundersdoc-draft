/**
 * /api/cosec/files/buy (0442): paid downloads for a client's own login.
 *
 *   GET  ?slug=<dashboard>  what this login may do with the dashboard's files: { mode, price, paid: [paths] }
 *        mode: "free" (the team, or the owner of a self-kept dashboard), "soon", "download" or "preview-or-pay".
 *   POST path=<file> (a form)  opens Stripe's page to pay for that one download (303 to Stripe), or straight to
 *        the file when it is already paid.
 */

import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, getUser, isAdmin } from "@/lib/supabase/server";
import { loadCompany } from "@/lib/cosec/load";
import { previewAsClient } from "@/lib/cosec/demo-store";
import { FILE_PATH } from "@/lib/cosec/edit";
import { siteUrl } from "@/lib/billing/stripe";
import { fileRule, priceLabel } from "@/lib/cosec/downloads";
import { clientPaths, paidPaths, startCheckout, switches } from "@/lib/cosec/downloads-server";

export const runtime = "nodejs";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(req: NextRequest) {
  const slug = (req.nextUrl.searchParams.get("slug") ?? "").slice(0, 120);
  /* local preview: COSEC_PREVIEW_AS=client shows the client's preview-and-pay view */
  if (!isSupabaseConfigured()) return json({ mode: previewAsClient() ? "preview-or-pay" : "free", price: priceLabel(switches().price), paid: [] });
  const user = await getUser();
  if (!user) return json({ error: "Sign in first." }, 401);
  const company = slug ? await loadCompany(slug) : null;
  if (!company) return json({ error: "Not found." }, 404);
  const team = await isAdmin();
  const selfOwner = company.managed === "self" && company.ownerId === user.id;
  const sw = switches();
  const mode = fileRule({ team, selfOwner, clientFiles: sw.clientFiles, paidDownloads: sw.paidDownloads, paid: false });
  const paid = mode === "preview-or-pay" ? [...(await paidPaths(company.slug))] : [];
  return json({ mode, price: priceLabel(sw.price), paid });
}

export async function POST(req: NextRequest) {
  const back = (to: string) => Response.redirect(new URL(to, req.nextUrl.origin), 303);
  const form = await req.formData().catch(() => null);
  const path = String(form?.get("path") ?? "");
  if (!FILE_PATH.test(path) || path.includes("..")) return json({ error: "That file could not be found." }, 404);
  if (!isSupabaseConfigured()) return back(`/api/cosec/files?path=${encodeURIComponent(path)}`);
  const user = await getUser();
  if (!user) return back(`/login?next=${encodeURIComponent(`/cosec/${path.split("/")[0]}/documents`)}`);
  const company = await loadCompany(path.split("/")[0]);
  if (!company) return json({ error: "That file could not be found." }, 404);
  const sw = switches();
  const team = await isAdmin();
  const selfOwner = company.managed === "self" && company.ownerId === user.id;
  const mode = fileRule({ team, selfOwner, clientFiles: sw.clientFiles, paidDownloads: sw.paidDownloads, paid: false });
  if (mode !== "preview-or-pay") return back(`/api/cosec/files?path=${encodeURIComponent(path)}`);
  const db = await createClient();
  if (!(await clientPaths(db, company)).has(path)) return json({ error: "This document is not on your dashboard." }, 404);
  if ((await paidPaths(company.slug)).has(path)) return back(`/api/cosec/files?path=${encodeURIComponent(path)}`);
  try {
    const url = await startCheckout(company, path, user.email ?? undefined, siteUrl(req.nextUrl.origin));
    return Response.redirect(url, 303);
  } catch (e) {
    console.error("[cosec downloads] checkout failed:", e);
    return json({ error: "The payment page could not be opened. Please try again in a moment, or reply to our email." }, 502);
  }
}
