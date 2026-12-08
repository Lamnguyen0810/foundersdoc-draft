import { NextRequest, NextResponse } from "next/server";
import { signStore } from "@/lib/sign/store";
import { createSend } from "@/lib/sign/service";
import { who } from "@/lib/sign/http";
import { codeRequired } from "@/lib/sign/code";
import { cleanChannel } from "@/lib/sign/watch";
import { formFields, formTitle, readDetails, signForm } from "@/lib/sign/forms";
import { formPdf } from "@/lib/sign/form-pdf";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";

/**
 * POST /api/sign/form/<slug> { company, name, email } — public (0347, FD Sign links).
 * Makes the client their own signing request from the link's letter (Founders Doc's signature
 * already on it, their details filled in) and returns their signing page, where they confirm
 * their email with a 6-digit code and sign. Founders Doc gets the signed copy (SIGN_FORM_CC,
 * default administrator@) and, when SIGN_FORM_SLACK_CHANNEL is set, Slack updates.
 *
 * Open to anyone, so: a hidden "website" box that people never fill (bots do), at most 5 an
 * hour per address and 3 a day per email on each server, and SIGN_FORM_DAILY_MAX (default 40)
 * a day in all.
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

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const form = signForm((await ctx.params).slug);
  if (!form)
    return NextResponse.json(
      { error: "This link is not valid." },
      { status: 404 },
    );
  const store = signStore();
  if (store === "no-secret-key")
    return NextResponse.json(
      { error: "Signing is not available right now. Please try again later." },
      { status: 503 },
    );

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  /* the hidden box: a person never sees it */
  if (String(body.website ?? "").trim())
    return NextResponse.json({ error: "Please try again." }, { status: 400 });
  const read = readDetails(body);
  if ("error" in read)
    return NextResponse.json({ error: read.error }, { status: 400 });
  const d = read.details;

  const w = who(req);
  if (
    tooMany(`ip:${w.ip ?? "?"}`, 5, HOUR) ||
    tooMany(`email:${d.email}`, 3, 24 * HOUR)
  )
    return NextResponse.json(
      {
        error:
          "Too many tries. Please wait a while, or email administrator@foundersdoc.com.",
      },
      { status: 429 },
    );

  const createdBy = `FD Sign link: ${form.slug}`;
  if (store.kind !== "memory" && isAdminClientConfigured()) {
    const max = Number(process.env.SIGN_FORM_DAILY_MAX) || 40;
    const since = new Date(Date.now() - 24 * HOUR).toISOString();
    const { count } = await supabaseAdmin()
      .from("sign_envelopes")
      .select("id", { count: "exact", head: true })
      .eq("created_by", createdBy)
      .gte("created_at", since);
    if ((count ?? 0) >= max)
      return NextResponse.json(
        {
          error:
            "This link is busy right now. Please email administrator@foundersdoc.com and we'll send it to you.",
        },
        { status: 429 },
      );
  }

  if (!(await store.boxesReady()) || !(await store.fieldsV2Ready()))
    return NextResponse.json(
      { error: "FD Sign is being set up. Please try again later." },
      { status: 503 },
    );
  if (codeRequired(store) && !(await store.codesReady()))
    return NextResponse.json(
      { error: "FD Sign is being set up. Please try again later." },
      { status: 503 },
    );

  const origin = req.nextUrl.origin;
  const pdf = await formPdf(form, origin).catch((e) => {
    console.error("[sign] form pdf failed:", e);
    return null;
  });
  if (!pdf)
    return NextResponse.json(
      {
        error:
          "The letter could not be prepared. Please email administrator@foundersdoc.com.",
      },
      { status: 500 },
    );

  const copy = (process.env.SIGN_FORM_CC ?? FD_COPY)
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => EMAIL.test(e))
    .slice(0, 5);
  const channel = cleanChannel(process.env.SIGN_FORM_SLACK_CHANNEL);
  const title = formTitle(form, d);

  try {
    const res = await createSend(store, {
      docs: [
        {
          title,
          fileName: `${
            title
              .replace(/[^\w .()&,–-]+/g, "")
              .replace(/[\s.]+$/, "")
              .trim() || form.title
          }.pdf`,
          bytes: pdf.bytes,
          esopHolderId: null,
          esopTranche: null,
          signers: [{ name: d.name, email: d.email, role: form.role }],
          fields: formFields(pdf.spots, d),
          cc: copy,
          ...(channel && channel !== "bad" ? { slackChannel: channel } : {}),
        },
      ],
      batch: false,
      message: null,
      createdBy,
      origin,
      who: w,
    });
    const envelopeId = res.envelopeIds[0];
    /* the audit trail says Founders Doc's signature was already on the letter (signed once, for the link) */
    if (envelopeId && pdf.spots.fd)
      await store
        .addEvent({
          envelope_id: envelopeId,
          signer_id: null,
          event: "fd_signed",
          ip: null,
          user_agent: null,
          detail: `${form.fdSignatory.name}, ${form.fdSignatory.title}`,
        })
        .catch(() => {});
    const link = res.links[0]?.link;
    if (!link) throw new Error("no signing link");
    return NextResponse.json({ ok: true, link: new URL(link).pathname });
  } catch (e) {
    console.error("[sign] form send failed:", e);
    return NextResponse.json(
      {
        error:
          "Could not prepare your letter. Please try again, or email administrator@foundersdoc.com.",
      },
      { status: 500 },
    );
  }
}
