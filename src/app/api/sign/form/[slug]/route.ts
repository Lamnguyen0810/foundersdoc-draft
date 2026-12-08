import { NextRequest, NextResponse, after } from "next/server";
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
import {
  SUPPORT_MAX_PAGES,
  appendSupport,
  linkPdf,
  resolveLink,
} from "@/lib/sign/form-pdf";
import { linkStarted } from "@/lib/sign/link-notify";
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
 * 0350: JSON, or multipart with "data" (the same JSON) and "support" (their ACRA BizFile: PDF, JPG or
 * PNG, up to 5 MB), which is put after the document so it travels with the signed copy. Slack: who
 * started signing (lib/sign/link-notify.ts).
 *
 * Open to anyone, so: a form sent less than 1.5 seconds after the page opened is a bot ("ms"; 0350,
 * instead of a hidden box, which phones' autofill filled in), at most 5 an hour per address and 3 a
 * day per email on each server, and SIGN_FORM_DAILY_MAX (default 40) a day for each link.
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
  /* 0353: waiting for someone to sign it once first */
  if (found === "waiting") return fail("This link isn't ready yet: it's waiting for the sender to sign first. Please try again a little later.", 409);
  if (!found) return fail("This link is not valid.", 404);
  const { link, original } = found;
  const from = senderName(link);
  const contact = link.owner && !link.fromFd ? link.owner.email : FD_COPY;

  /* JSON, or a form with their BizFile (0350) */
  let body: Record<string, unknown> = {};
  let support: {
    bytes: Uint8Array;
    type: "pdf" | "png" | "jpg";
    name: string;
  } | null = null;
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    if (!form) return fail("Please try again.", 400);
    try {
      body = JSON.parse(String(form.get("data") ?? "{}"));
    } catch {
      return fail("Please try again.", 400);
    }
    const f = form.get("support");
    if (f instanceof File && f.size) {
      if (f.size > 5 * 1024 * 1024)
        return fail(
          "The BizFile is over 5 MB. Please upload a smaller file (a PDF is best).",
          413,
        );
      const b = new Uint8Array(await f.arrayBuffer());
      const type =
        String.fromCharCode(...b.slice(0, 5)) === "%PDF-"
          ? "pdf"
          : b[0] === 0x89 && b[1] === 0x50
            ? "png"
            : b[0] === 0xff && b[1] === 0xd8
              ? "jpg"
              : null;
      if (!type)
        return fail("Please upload the BizFile as a PDF, JPG or PNG.", 400);
      support = { bytes: b, type, name: f.name.slice(0, 120) || "BizFile" };
    }
  } else body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  /* a person takes more than 1.5 seconds to fill in the form; a bot doesn't (0350: replaces the hidden box) */
  const ms = Number(body.ms);
  if (Number.isFinite(ms) && ms >= 0 && ms < 1500)
    return fail("Please try again.", 400);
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

  /* 0350: their BizFile after the document */
  if (support) {
    const withIt = await appendSupport(bytes, support);
    if ("error" in withIt)
      return fail(
        withIt.error === "locked"
          ? "This BizFile is password-protected, so it can't be attached. Please download a fresh copy from ACRA (or take a screenshot), or remove it to continue without it."
          : withIt.error === "pages"
            ? `This file has more than ${SUPPORT_MAX_PAGES} pages. A BizFile is usually 2 to 5 pages: please check it's the right file, or remove it to continue without it.`
            : "This file couldn't be opened. Please try a PDF or a photo of your BizFile, or remove it to continue without it.",
        400,
      );
    bytes = withIt.bytes;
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
  /* the request's Slack lines go where the link's do (0350: a Founders Doc link without its own channel uses SIGN_FORM_SLACK_CHANNEL) */
  const channel = cleanChannel(
    link.slackChannel ??
      (link.fromFd ? process.env.SIGN_FORM_SLACK_CHANNEL : null),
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
          ...(support
            ? {
                supplements: [
                  `ACRA BizFile added by ${d.name} (${support.name}), after the document`,
                ],
              }
            : {}),
          ...(channel && channel !== "bad" ? { slackChannel: channel } : {}),
        },
      ],
      batch: false,
      message: null,
      /* 0355: they are on the page: one email (the code), not a "please sign" email too */
      quiet: true,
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
    after(() => linkStarted(link, d, support ? "ACRA BizFile" : null));
    /* ?start=1: the signing page emails the code straight away */
    return NextResponse.json({
      ok: true,
      link: `${new URL(to).pathname}?start=1`,
    });
  } catch (e) {
    console.error("[sign] link send failed:", e);
    return fail(
      `Could not prepare your document. Please try again, or email ${contact}.`,
      500,
    );
  }
}
