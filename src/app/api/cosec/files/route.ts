/**
 * /api/cosec/files (0374): open a file that came with a client's email, or
 * that the team uploaded.
 * Founders Doc admins, and (0375) the owner of a dashboard they made
 * themselves. 0434: a Founders Doc client's own login, once COSEC_CLIENT_FILES=on
 * (Vercel), may open the files it is shown: its documents and the attachments of
 * the emails shown to it, nothing else (a team-only or locked email's files never).
 * Until then the client gets a short page saying downloads are coming soon.
 * 0442: with COSEC_PAID_DOWNLOADS=on too, a client previews free and pays S$2 to download (lib/cosec/downloads).
 *
 *   GET  ?path=<slug>/<email id>/<n>-<name>   a link to the private file
 *        that works for one minute (a client who has not paid gets a page to preview or pay).
 *   GET  ?path=…&view=1   0442: the file itself, for the preview drawn in the dashboard (PDFs and pictures).
 *   PUT  ?path=…   local preview only (no database): keeps the file in
 *        memory so the import can be tried end to end.
 */

import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, getUser } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { demoFiles } from "@/lib/cosec/demo-store";
import { FILE_PATH } from "@/lib/cosec/edit";
import { loadCompany } from "@/lib/cosec/load";
import { clientPaths, isPaid, switches } from "@/lib/cosec/downloads-server";
import { fileName, fileRule, previewKind, priceLabel } from "@/lib/cosec/downloads";

/** 0434: a short page instead of an error, for a client whose download is not open (yet). */
const esc = (v: string) => v.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const page = (title: string, text: string, status = 403, extra = "") =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>body{margin:0;font:15px/1.6 Inter,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:#f6f6f4;color:#161616;display:grid;place-items:center;min-height:100vh}main{max-width:460px;margin:24px;background:#fff;border:1px solid #e7e6e1;border-radius:12px;padding:28px}b{display:block;font-size:18px;margin-bottom:6px}p{margin:0;color:#555}a{color:#161616}.btn{display:block;width:100%;margin-top:18px;padding:13px 16px;border:0;border-radius:8px;background:#f3bf4b;color:#0f0f0f;font:600 15px/1.2 inherit;cursor:pointer;text-align:center;text-decoration:none}.btn.ghost{background:#fff;border:1px solid #d6d6d6;margin-top:10px}.small{font-size:13px;color:#8a8a8a;margin-top:12px}</style></head><body><main><b>${title}</b><p>${text}</p>${extra}<p style="margin-top:14px"><a href="javascript:history.back()">&larr; Back to the dashboard</a></p></main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

/** 0442: the file's bytes, shown in the page (never saved by the browser as a download) */
const inline = (bytes: Blob, path: string) =>
  new Response(bytes, {
    headers: {
      "content-type": previewKind(path) === "pdf" ? "application/pdf" : bytes.type || "application/octet-stream",
      "content-disposition": "inline",
      "cache-control": "no-store, private",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex",
    },
  });

export const runtime = "nodejs";

const pathOf = (req: NextRequest) => {
  const p = req.nextUrl.searchParams.get("path") ?? "";
  return FILE_PATH.test(p) && !p.includes("..") ? p : "";
};

export async function GET(req: NextRequest) {
  const path = pathOf(req);
  if (!path) return Response.json({ error: "That file could not be found." }, { status: 404 });
  if (!isSupabaseConfigured()) {
    const f = demoFiles().get(path);
    if (!f) return Response.json({ error: "That file could not be found." }, { status: 404 });
    return new Response(f.bytes as BodyInit, { headers: { "content-type": f.type, "content-disposition": `inline; filename="${path.split("/").pop()!.replace(/^\d+-/, "")}"`, "cache-control": "no-store" } });
  }
  /* Who may open it is decided by the storage rules (supabase/158, 159): a Founders Doc admin, any file; the owner of a dashboard they made themselves, that dashboard's files; nobody else. */
  const user = await getUser();
  if (!user) return Response.json({ error: "Sign in to open this file." }, { status: 401 });
  const view = req.nextUrl.searchParams.get("view") === "1";
  const db = await createClient();
  if (view) {
    if (!previewKind(path)) return page("No preview for this file", "This kind of file cannot be shown in the dashboard.", 415);
    const own = await db.storage.from("cosec-files").download(path);
    if (!own.error && own.data) return inline(own.data, path);
  } else {
    const { data, error } = await db.storage.from("cosec-files").createSignedUrl(path, 60);
    if (!error && data?.signedUrl) return Response.redirect(data.signedUrl, 302);
  }

  /* 0434: a client's own login: only a file it is shown, and only once client downloads are switched on */
  const company = await loadCompany(path.split("/")[0]);
  if (!company) return Response.json({ error: "That file could not be found." }, { status: 404 });
  const sw = switches();
  const rule = fileRule({ team: false, selfOwner: false, clientFiles: sw.clientFiles, paidDownloads: sw.paidDownloads, paid: false });
  if (rule === "soon") {
    return page("Downloads are coming soon", "Opening documents from the dashboard will be available shortly. In the meantime, simply reply to our email and we will send you the document.");
  }
  /* the emails this login is shown: the database gives a client only those (visibility "client", not locked) */
  if (!(await clientPaths(db, company)).has(path)) return page("Not available", "This document is not on your dashboard. If you need it, please reply to our email.", 404);
  const admin = supabaseAdmin().storage.from("cosec-files");

  /* 0442: the preview drawn in the dashboard is free */
  if (view) {
    const got = await admin.download(path);
    if (got.error || !got.data) return Response.json({ error: "That file could not be found." }, { status: 404 });
    return inline(got.data, path);
  }

  /* 0442: downloading costs S$2 a document, once per company */
  if (rule === "preview-or-pay" && !(await isPaid(company.slug, path))) {
    const name = esc(fileName(path));
    const price = priceLabel(sw.price);
    const back = `/cosec/${encodeURIComponent(company.slug)}/documents`;
    return page(
      `Download “${name}”`,
      `You can read every document free on your dashboard. To keep a copy, the download is ${price}, paid once: after that, anyone at ${esc(company.name)} can download it again.`,
      402,
      `<form method="post" action="/api/cosec/files/buy"><input type="hidden" name="path" value="${esc(path)}"><button class="btn" type="submit">Pay ${price} and download</button></form>${previewKind(path) ? `<a class="btn ghost" href="${back}?preview=${encodeURIComponent(path)}">Read it free on the dashboard</a>` : ""}<p class="small">Paid securely on Stripe. We never see your card details.</p>`,
    );
  }
  const signed = await admin.createSignedUrl(path, 60, { download: fileName(path) });
  if (signed.error || !signed.data?.signedUrl) return Response.json({ error: "That file could not be found." }, { status: 404 });
  return Response.redirect(signed.data.signedUrl, 302);
}

export async function PUT(req: NextRequest) {
  if (isSupabaseConfigured()) return Response.json({ error: "Files go straight to storage." }, { status: 405 });
  const path = pathOf(req);
  if (!path) return Response.json({ error: "Bad path." }, { status: 400 });
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > 26_214_400) return Response.json({ error: "That file is over 25 MB." }, { status: 413 });
  demoFiles().set(path, { type: req.headers.get("content-type") ?? "application/octet-stream", bytes });
  return Response.json({ ok: true });
}
