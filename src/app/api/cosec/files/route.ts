/**
 * /api/cosec/files (0374): open a file that came with a client's email, or
 * that the team uploaded.
 * Founders Doc admins, and (0375) the owner of a dashboard they made
 * themselves. 0434: a Founders Doc client's own login, once COSEC_CLIENT_FILES=on
 * (Vercel), may open the files it is shown: its documents and the attachments of
 * the emails shown to it, nothing else (a team-only or locked email's files never).
 * Until then the client gets a short page saying downloads are coming soon.
 *
 *   GET  ?path=<slug>/<email id>/<n>-<name>   a link to the private file
 *        that works for one minute.
 *   PUT  ?path=…   local preview only (no database): keeps the file in
 *        memory so the import can be tried end to end.
 */

import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, getUser } from "@/lib/supabase/server";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { demoFiles } from "@/lib/cosec/demo-store";
import { FILE_PATH } from "@/lib/cosec/edit";
import { loadCompany } from "@/lib/cosec/load";
import { clientFilePaths } from "@/lib/cosec/client-view";

/** 0434: a short page instead of an error, for a client whose download is not open (yet). */
const page = (title: string, text: string, status = 403) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;font:15px/1.6 Inter,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:#f6f6f4;color:#161616;display:grid;place-items:center;min-height:100vh}main{max-width:460px;margin:24px;background:#fff;border:1px solid #e7e6e1;border-radius:12px;padding:28px}b{display:block;font-size:18px;margin-bottom:6px}p{margin:0;color:#555}a{color:#161616}</style></head><body><main><b>${title}</b><p>${text}</p><p style="margin-top:14px"><a href="javascript:history.back()">&larr; Back to the dashboard</a></p></main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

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
  if (!(await getUser())) return Response.json({ error: "Sign in to open this file." }, { status: 401 });
  const db = await createClient();
  const { data, error } = await db.storage.from("cosec-files").createSignedUrl(path, 60);
  if (!error && data?.signedUrl) return Response.redirect(data.signedUrl, 302);

  /* 0434: a client's own login: only a file it is shown, and only once client downloads are switched on */
  const company = await loadCompany(path.split("/")[0]);
  if (!company) return Response.json({ error: "That file could not be found." }, { status: 404 });
  if ((process.env.COSEC_CLIENT_FILES ?? "").trim().toLowerCase() !== "on" || !isAdminClientConfigured()) {
    return page("Downloads are coming soon", "Opening documents from the dashboard will be available shortly. In the meantime, simply reply to our email and we will send you the document.");
  }
  /* the emails this login is shown: the database gives a client only those (visibility "client", not locked) */
  const shown = await db.from("cosec_emails").select("attachments, cosec_companies!inner(slug)").eq("cosec_companies.slug", company.slug).eq("visibility", "client").eq("locked", false).limit(2000);
  const allowed = clientFilePaths(company, ((shown.data ?? []) as Array<{ attachments: Array<{ path?: string }> | null }>).map((e) => ({ attachments: (e.attachments ?? []) as never })));
  if (!allowed.has(path)) return page("Not available", "This document is not on your dashboard. If you need it, please reply to our email.", 404);
  const signed = await supabaseAdmin().storage.from("cosec-files").createSignedUrl(path, 60);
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
