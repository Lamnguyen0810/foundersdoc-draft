import { NextRequest, NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { adminEmail } from "@/lib/sign/http";
import { signAccount } from "@/lib/sign/account";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { canEdit, readLink, type SignLink } from "@/lib/sign/links";
import { linkStore, type LinkSave } from "@/lib/sign/links-store";
import { codeFormLink } from "@/lib/sign/form-pdf";
import { SIGN_FORMS } from "@/lib/sign/forms";

/**
 * 0348 · 0349: FD Sign links (our own PowerForms) on the dashboard, for every FD Sign account.
 * Each account sees and changes its own links; Founders Doc admins also the Founders Doc ones.
 *   GET  → { links: [{ ...link, url, stats }], ready, ready154, admin, builtIn }
 *   POST multipart "meta" (JSON) + "file" (PDF; optional when editing: it keeps its document)
 *        + "signature" (PNG, the sender's drawn signature for "sign once now"; optional)
 *        meta = { title, slug, heading?, intro?, role?, askCompany, first: { mode, name, title },
 *                 drawn?, keepDrawn?, cc, slackChannel?, fromFd? (admins), fields, editing?: slug }
 *        or meta = { builtIn: "engagement" } (admins) to move the 0347 letter here (same link).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX = 10 * 1024 * 1024;
const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });
const SETUP =
  "Signing links are being set up: run supabase/153_fd_sign_links.sql and 154_fd_sign_links_for_everyone.sql in Supabase, then try again.";

export async function GET(req: NextRequest) {
  const me = await signAccount();
  if (!me) return fail("Please sign in.", 401);
  const admin = !!(await adminEmail());
  const store = linkStore();
  if (!store)
    return fail(
      "Signing links can't be stored yet (SUPABASE_SECRET_KEY is not set).",
      503,
    );
  if (!(await store.ready()))
    return NextResponse.json({
      links: [],
      ready: false,
      ready154: false,
      admin,
      builtIn: [],
    });
  const ready154 = await store.ready154();
  const links = await store.list(me.id, admin);
  const stats = await store
    .stats([
      ...links.map((l) => l.slug),
      ...(admin ? Object.keys(SIGN_FORMS) : []),
    ])
    .catch(() => new Map());
  const origin = req.nextUrl.origin;
  const builtIn = admin
    ? Object.values(SIGN_FORMS)
        .filter((f) => !links.some((l) => l.slug === f.slug))
        .map((f) => ({
          slug: f.slug,
          title: f.title,
          url: `${origin}/sign/form/${f.slug}`,
          stats: stats.get(f.slug) ?? null,
        }))
    : [];
  return NextResponse.json({
    ready: true,
    ready154,
    admin,
    links: links.map((l) => ({
      ...l,
      url: `${origin}/sign/form/${l.slug}`,
      stats: stats.get(l.slug) ?? { started: 0, signed: 0, last: null },
    })),
    builtIn,
  });
}

export async function POST(req: NextRequest) {
  const me = await signAccount();
  if (!me) return fail("Please sign in.", 401);
  /* a public link sends emails in this account's name: a confirmed email first */
  if (isSupabaseConfigured() && !me.confirmed)
    return fail(
      "Please confirm your email address first (check your inbox), then make the link.",
      403,
    );
  const admin = !!(await adminEmail());
  const store = linkStore();
  if (!store)
    return fail(
      "Signing links can't be stored yet (SUPABASE_SECRET_KEY is not set).",
      503,
    );
  if (!(await store.ready()) || !(await store.ready154()))
    return fail(SETUP, 503);
  const by = me.email;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Send the form with the document.", 400);
  }
  let meta: Record<string, unknown>;
  try {
    meta = JSON.parse(String(form.get("meta") ?? ""));
  } catch {
    return fail("Bad form.", 400);
  }

  /* move the built-in Letter of Engagement here (Founders Doc admins): same address, same boxes, now editable */
  if (typeof meta.builtIn === "string") {
    if (!admin) return fail("Founders Doc admins only.", 403);
    if (await store.get(meta.builtIn))
      return fail("That link is already on the dashboard.", 409);
    const found = await codeFormLink(meta.builtIn, req.nextUrl.origin);
    if (!found) return fail("That built-in link could not be read.", 404);
    const link: LinkSave = {
      ...found.link,
      cc: ["administrator@foundersdoc.com"],
      owner: null,
      fromFd: true,
    };
    await store.save(link, found.original, null, by);
    return NextResponse.json({ ok: true, slug: link.slug });
  }

  const editing =
    typeof meta.editing === "string" ? await store.get(meta.editing) : null;
  if (typeof meta.editing === "string" && !editing)
    return fail("That link no longer exists.", 404);
  if (editing && !canEdit(editing, me, admin))
    return fail("Only the person who made this link can change it.", 403);

  let bytes: Uint8Array | null = null;
  let fileName = editing?.fileName ?? "document.pdf";
  const file = form.get("file");
  if (file instanceof File) {
    if (file.size > MAX) return fail("The document is over 10 MB.", 413);
    bytes = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-")
      return fail("Please upload a PDF.", 400);
    fileName = file.name.slice(0, 200) || "document.pdf";
  } else if (!editing) return fail("Add the document.", 400);

  let pages = editing?.pageCount ?? 0;
  if (bytes) {
    try {
      pages = (
        await PDFDocument.load(bytes, { ignoreEncryption: true })
      ).getPageCount();
    } catch {
      return fail(
        "This PDF could not be read. If it has a password, remove it and try again.",
        400,
      );
    }
  }

  /* the sender's drawn signature (sign once now): a small PNG */
  let png: Uint8Array | null | undefined = undefined;
  const sig = form.get("signature");
  if (sig instanceof File) {
    if (sig.size > 300 * 1024)
      return fail(
        "The drawn signature is too large. Please draw it again.",
        413,
      );
    png = new Uint8Array(await sig.arrayBuffer());
    if (png[0] !== 0x89 || png[1] !== 0x50)
      return fail(
        "The drawn signature could not be read. Please draw it again.",
        400,
      );
  } else if (meta.keepDrawn !== true) png = null;

  const read = readLink(
    { ...meta, drawn: !!png || meta.keepDrawn === true },
    pages,
  );
  if ("error" in read) return fail(read.error, 400);
  const next = read.link;
  if (next.first.mode !== "once") png = null;
  /* the built-in letter's address belongs to Founders Doc */
  if (!admin && Object.hasOwn(SIGN_FORMS, next.slug))
    return fail("That web address is taken. Choose another.", 409);
  if (editing && next.slug !== editing.slug)
    return fail(
      "The web address can't be changed once a link is made (people may already have it). Make a new link instead.",
      400,
    );
  if (!editing && (await store.get(next.slug)))
    return fail(
      "That web address is already used by another link. Choose another.",
      409,
    );

  /* whose link: a new one is the account's own; editing keeps its owner. From Founders Doc: admins only */
  const owner: SignLink["owner"] = editing
    ? editing.owner
    : { id: me.id, email: me.email, name: me.name };
  const fromFd = admin
    ? editing && !editing.owner
      ? true
      : meta.fromFd === true
    : false;

  await store.save(
    {
      ...next,
      owner,
      fromFd,
      active: editing?.active ?? true,
      fileName,
      pageCount: pages,
    },
    bytes,
    png,
    by,
  );
  return NextResponse.json({
    ok: true,
    slug: next.slug,
    url: `${req.nextUrl.origin}/sign/form/${next.slug}`,
  });
}
