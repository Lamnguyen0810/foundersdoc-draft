import { NextRequest, NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { adminEmail } from "@/lib/sign/http";
import { readLink, type SignLink } from "@/lib/sign/links";
import { linkStore } from "@/lib/sign/links-store";
import { codeFormLink } from "@/lib/sign/form-pdf";
import { SIGN_FORMS } from "@/lib/sign/forms";

/**
 * 0348: FD Sign links on the dashboard (Founders Doc admins only). Our own PowerForms.
 *   GET  → { links: [{ ...link, url, stats }], ready, builtIn: [slug not yet moved here] }
 *   POST multipart "meta" (JSON) + "file" (PDF; optional when editing a link: it keeps its document)
 *        meta = { title, slug, heading?, intro?, role?, askCompany, fd: { name, title } | null,
 *                 cc, slackChannel?, fields, editing?: slug }
 *        or meta = { builtIn: "engagement" } to move the 0347 Letter of Engagement here (same link).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX = 10 * 1024 * 1024;
const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });
const SETUP =
  "FD Sign links are being set up: run supabase/153_fd_sign_links.sql in Supabase, then try again.";

export async function GET(req: NextRequest) {
  if (!(await adminEmail())) return fail("Founders Doc admins only.", 403);
  const store = linkStore();
  if (!store)
    return fail(
      "SUPABASE_SECRET_KEY is not set, so FD Sign links can't be stored yet.",
      503,
    );
  if (!(await store.ready()))
    return NextResponse.json({ links: [], ready: false, builtIn: [] });
  const links = await store.list();
  const stats = await store
    .stats([...links.map((l) => l.slug), ...Object.keys(SIGN_FORMS)])
    .catch(() => new Map());
  const origin = req.nextUrl.origin;
  const builtIn = Object.values(SIGN_FORMS)
    .filter((f) => !links.some((l) => l.slug === f.slug))
    .map((f) => ({
      slug: f.slug,
      title: f.title,
      url: `${origin}/sign/form/${f.slug}`,
      stats: stats.get(f.slug) ?? null,
    }));
  return NextResponse.json({
    ready: true,
    links: links.map((l) => ({
      ...l,
      url: `${origin}/sign/form/${l.slug}`,
      stats: stats.get(l.slug) ?? { started: 0, signed: 0, last: null },
    })),
    builtIn,
  });
}

export async function POST(req: NextRequest) {
  const by = await adminEmail();
  if (!by) return fail("Founders Doc admins only.", 403);
  const store = linkStore();
  if (!store)
    return fail(
      "SUPABASE_SECRET_KEY is not set, so FD Sign links can't be stored yet.",
      503,
    );
  if (!(await store.ready())) return fail(SETUP, 503);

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

  /* move the built-in Letter of Engagement here: same address, same boxes, now editable */
  if (typeof meta.builtIn === "string") {
    if (await store.get(meta.builtIn))
      return fail("That link is already on the dashboard.", 409);
    const found = await codeFormLink(meta.builtIn, req.nextUrl.origin);
    if (!found) return fail("That built-in link could not be read.", 404);
    const link: Omit<SignLink, "updatedAt" | "updatedBy"> = {
      ...found.link,
      cc: ["administrator@foundersdoc.com"],
    };
    await store.save(link, found.original, by);
    return NextResponse.json({ ok: true, slug: link.slug });
  }

  const editing =
    typeof meta.editing === "string" ? await store.get(meta.editing) : null;
  if (typeof meta.editing === "string" && !editing)
    return fail("That link no longer exists.", 404);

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
  if (!pages) {
    const old = editing ? await store.pdf(editing.slug) : null;
    pages = old
      ? (await PDFDocument.load(old, { ignoreEncryption: true })).getPageCount()
      : 0;
  }

  const read = readLink(meta, pages);
  if ("error" in read) return fail(read.error, 400);
  const next = read.link;
  /* a new address must be free (editing keeps its own; changing it moves the link) */
  if (next.slug !== editing?.slug && (await store.get(next.slug)))
    return fail(
      "That web address is already used by another link. Choose another.",
      409,
    );
  if (editing && next.slug !== editing.slug)
    return fail(
      "The web address can't be changed once a link is made (people may already have it). Make a new link instead.",
      400,
    );

  await store.save(
    { ...next, active: editing?.active ?? true, fileName, pageCount: pages },
    bytes,
    by,
  );
  return NextResponse.json({
    ok: true,
    slug: next.slug,
    url: `${req.nextUrl.origin}/sign/form/${next.slug}`,
  });
}
