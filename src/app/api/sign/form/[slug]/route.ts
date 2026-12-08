import { NextRequest, NextResponse } from "next/server";
import { signStore } from "@/lib/sign/store";
import { createSend } from "@/lib/sign/service";
import { who } from "@/lib/sign/http";
import { codeRequired } from "@/lib/sign/code";
import { cleanChannel } from "@/lib/sign/watch";
import { allowance, blockReason } from "@/lib/sign/allowance";
import {
  clientFields,
  readLinkDetails,
  requestTitle,
  senderName,
} from "@/lib/sign/links";
import { linkCreator } from "@/lib/sign/links-store";
import { linkPdf, resolveLink } from "@/lib/sign/form-pdf";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";

/**
 * POST /api/sign/form/<slug> { company?, name, email } — public (0347 · 0348 · 0349, FD Sign links).
 * Makes the person their own signing request from the link's document (the sender's signature
 * already on it when they signed once, their details filled in) and returns their signing page,
 * where they confirm their email with a 6-digit code and sign.
 *
 * Whose request it is: a link made by an FD Sign account is sent as from that account (it shows in
 * their My documents and counts towards their plan); a Founders Doc link is from Founders Doc.
 * Copies go exactly to the link's "send each signed copy to" (none when empty). Only the built-in
 * Letter of Engagement (no settings of its own) copies SIGN_FORM_CC / administrator@.
 *
 * Open to anyone, so: a hidden "website" box that people never fill (bots do), at most 5 an
 * hour per address and 3 a day per email on each server, and SIGN_FORM_DAILY_MAX (default 40)
 * a day for each link.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOUR = 60 * 60 * 1000;
const tries = new Map<string, number[]>();
function tooMany(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (tries.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) return true;
  list.push(now);
  if (tries.size > 5000) tries.clear();
  tries.set(key, list);
  return false;
}

const FD_COPY = "administrator@foundersdoc.com";
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const slug = (await ctx.params).slug;
  const store = signStore();
  if (store === "no-secret-key")
    return fail(
      "Signing is not available right now. Please try again later.",
      503,
    );
  const origin = req.nextUrl.origin;
  const found = await resolveLink(slug, origin).catch((e) => {
    console.error("[sign] link failed:", e);
    return null;
  });
  if (found === "paused")
    return fail(
      "This link is paused. Please ask the sender for a new one.",
      410,
    );
  if (!found) return fail("This link is not valid.", 404);
  const { link, original } = found;
  const from = senderName(link);
  const contact = link.owner && !link.fromFd ? link.owner.email : FD_COPY;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  /* the hidden box: a person never sees it */
  if (String(body.website ?? "").trim()) return fail("Please try again.", 400);
  const read = readLinkDetails(body, link.askCompany);
  if ("error" in read) return fail(read.error, 400);
  const d = read.details;

  const w = who(req);
  if (
    tooMany(`ip:${w.ip ?? "?"}`, 5, HOUR) ||
    tooMany(`email:${d.email}`, 3, 24 * HOUR)
  )
    return fail(
      `Too many tries. Please wait a while, or email ${contact}.`,
      429,
    );

  const createdBy = linkCreator(link.slug);
  if (store.kind !== "memory" && isAdminClientConfigured()) {
    const max = Number(process.env.SIGN_FORM_DAILY_MAX) || 40;
    const since = new Date(Date.now() - 24 * HOUR).toISOString();
    const { count } = await supabaseAdmin()
      .from("sign_envelopes")
      .select("id", { count: "exact", head: true })
      .eq("created_by", createdBy)
      .gte("created_at", since);
    if ((count ?? 0) >= max)
      return fail(
        `This link is busy right now. Please email ${contact} and they'll send it to you.`,
        429,
      );
  }

  /* a link made by an FD Sign account is its request: it uses that account's plan */
  const owner = link.owner && !link.fromFd ? link.owner : null;
  if (owner) {
    const allow = await allowance(
      { id: owner.id, email: owner.email, name: owner.name, confirmed: true },
      store,
    ).catch(() => null);
    if (!allow || blockReason(allow))
      return fail(
        `This link can't take more signatures right now. Please contact ${from} (${owner.email}).`,
        429,
      );
  }

  if (!(await store.boxesReady()) || !(await store.fieldsV2Ready()))
    return fail("FD Sign is being set up. Please try again later.", 503);
  if (codeRequired(store) && !(await store.codesReady()))
    return fail("FD Sign is being set up. Please try again later.", 503);

  let bytes: Uint8Array;
  try {
    bytes = await linkPdf(link, original, origin);
  } catch (e) {
    console.error("[sign] link pdf failed:", e);
    return fail(
      `The document could not be prepared. Please email ${contact}.`,
      500,
    );
  }

  /* copies: exactly the link's list; only the built-in letter (never saved on the dashboard) falls back to Founders Doc's */
  const builtIn = !link.updatedAt;
  const copies = (
    builtIn ? (process.env.SIGN_FORM_CC ?? FD_COPY).split(",") : link.cc
  )
    .map((e) => e.trim().toLowerCase())
    .filter((e) => EMAIL.test(e))
    .slice(0, 5);
  if (copies.length && !(await store.viewersReady()))
    return fail("FD Sign is being set up. Please try again later.", 503);
  const channel = cleanChannel(
    link.slackChannel ?? (builtIn ? process.env.SIGN_FORM_SLACK_CHANNEL : null),
  );
  const title = requestTitle(link, d);

  try {
    const res = await createSend(store, {
      docs: [
        {
          title,
          fileName: `${
            title
              .replace(/[^\w .()&,–-]+/g, "")
              .replace(/[\s.]+$/, "")
              .trim() || link.title
          }.pdf`,
          bytes,
          esopHolderId: null,
          esopTranche: null,
          signers: [{ name: d.name, email: d.email, role: link.role }],
          fields: clientFields(link, d),
          cc: copies,
          ...(channel && channel !== "bad" ? { slackChannel: channel } : {}),
        },
      ],
      batch: false,
      message: null,
      createdBy,
      ...(owner
        ? {
            createdByName: owner.email,
            owner: {
              id: owner.id,
              email: owner.email,
              name: owner.name,
              folderId: null,
            },
          }
        : {}),
      origin,
      who: w,
    });
    const envelopeId = res.envelopeIds[0];
    /* the audit trail says how the sender signed: once for the link, or already on the document */
    const signer = link.first.name || owner?.name || from;
    if (envelopeId && link.first.mode !== "none")
      await store
        .addEvent({
          envelope_id: envelopeId,
          signer_id: null,
          event: link.first.mode === "once" ? "fd_signed" : "presigned",
          ip: null,
          user_agent: null,
          detail: link.first.title ? `${signer}, ${link.first.title}` : signer,
        })
        .catch(() => {});
    const to = res.links[0]?.link;
    if (!to) throw new Error("no signing link");
    return NextResponse.json({ ok: true, link: new URL(to).pathname });
  } catch (e) {
    console.error("[sign] link send failed:", e);
    return fail(
      `Could not prepare your document. Please try again, or email ${contact}.`,
      500,
    );
  }
}
