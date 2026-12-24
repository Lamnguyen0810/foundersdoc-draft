import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { isStripeConfigured, stripe } from "@/lib/billing/stripe";
import { teamNotice } from "@/lib/sign/slack";
import { maskEmail } from "@/lib/sign/code";
import { cosecChannel } from "./access";
import { clientFilePaths } from "./client-view";
import { downloadPrice, on, priceLabel } from "./downloads";
import type { CosecCompany } from "./types";

/**
 * 0442: paid downloads for a client's own login (S$2 a document, once per company). Paying is on Stripe's own page;
 * this server never sees a card. The webhook and the return page both confirm a payment; both are safe to repeat.
 */

export const switches = () => ({
  clientFiles: on(process.env.COSEC_CLIENT_FILES) && isAdminClientConfigured(),
  paidDownloads: on(process.env.COSEC_PAID_DOWNLOADS) && isStripeConfigured(),
  price: downloadPrice(process.env.COSEC_DOWNLOAD_PRICE_CENTS),
});

/** the files a client's own login may open on this dashboard (its documents, and the attachments of emails shown to it) */
export async function clientPaths(db: SupabaseClient, company: CosecCompany): Promise<Set<string>> {
  const shown = await db.from("cosec_emails").select("attachments, cosec_companies!inner(slug)").eq("cosec_companies.slug", company.slug).eq("visibility", "client").eq("locked", false).limit(2000);
  return clientFilePaths(company, ((shown.data ?? []) as Array<{ attachments: Array<{ path?: string }> | null }>).map((e) => ({ attachments: (e.attachments ?? []) as never })));
}

async function companyId(slug: string): Promise<string | null> {
  const r = await supabaseAdmin().from("cosec_companies").select("id").eq("slug", slug).maybeSingle();
  return (r.data as { id: string } | null)?.id ?? null;
}

/** the files already paid for on this dashboard (empty until supabase/196 is run) */
export async function paidPaths(slug: string): Promise<Set<string>> {
  const id = await companyId(slug);
  if (!id) return new Set();
  const r = await supabaseAdmin().from("cosec_downloads").select("path").eq("company_id", id).eq("status", "paid").limit(5000);
  return new Set(((r.data ?? []) as Array<{ path: string }>).map((x) => x.path));
}

export async function isPaid(slug: string, path: string): Promise<boolean> {
  return (await paidPaths(slug)).has(path);
}

/** opens Stripe's page for one download; gives the page's address */
export async function startCheckout(company: CosecCompany, path: string, email: string | undefined, origin: string): Promise<string> {
  const id = await companyId(company.slug);
  if (!id) throw new Error("company not found");
  const { price } = switches();
  const ref = randomUUID();
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer_email: email || undefined,
    line_items: [{ quantity: 1, price_data: { currency: "sgd", unit_amount: price, product_data: { name: "FD Cosec: document download", description: company.name } } }],
    metadata: { product: "fd_cosec_download", download_id: ref },
    payment_intent_data: { metadata: { product: "fd_cosec_download", download_id: ref }, description: `FD Cosec document download (${company.name})` },
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    success_url: `${origin}/api/cosec/files/paid?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/cosec/${encodeURIComponent(company.slug)}/documents`,
  });
  const ins = await supabaseAdmin().from("cosec_downloads").insert({ id: ref, company_id: id, path, email: email?.toLowerCase() || null, stripe_session: session.id, amount_cents: price, currency: "sgd" });
  if (ins.error) throw new Error(`could not keep the payment: ${ins.error.message}`);
  if (!session.url) throw new Error("Stripe gave no page to pay on.");
  return session.url;
}

/** a Stripe page was paid: mark the download paid; gives the dashboard and file (the webhook and the return page both call this) */
export async function confirmDownload(sessionId: string): Promise<{ slug: string; path: string } | null> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId) || !isStripeConfigured() || !isAdminClientConfigured()) return null;
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.metadata?.product !== "fd_cosec_download" || session.payment_status !== "paid") return null;
  const db = supabaseAdmin();
  const r = await db.from("cosec_downloads").select("id, path, status, email, cosec_companies!inner(slug, name)").eq("stripe_session", session.id).maybeSingle();
  const row = r.data as { id: string; path: string; status: string; email: string | null; cosec_companies: { slug: string; name: string } } | null;
  if (!row || row.id !== session.metadata.download_id) return null;
  if (row.status !== "paid") {
    const up = await db.from("cosec_downloads").update({ status: "paid", paid_at: new Date().toISOString(), amount_cents: session.amount_total ?? undefined }).eq("id", row.id).eq("status", "pending").select("id");
    if ((up.data ?? []).length) {
      const who = row.email ? maskEmail(row.email) : "A client";
      await teamNotice(`💳 ${who} paid ${priceLabel(session.amount_total ?? switches().price)} to download a document from the ${row.cosec_companies.name} Cosec dashboard`, cosecChannel()).catch(() => undefined);
    }
  }
  return { slug: row.cosec_companies.slug, path: row.path };
}
