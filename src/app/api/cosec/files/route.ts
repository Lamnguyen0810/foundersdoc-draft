/**
 * /api/cosec/files (0374): open a file that came with a client's email, or
 * that the team uploaded.
 * Founders Doc admins only for now (client login is off; clients get file
 * access in a later step, on purpose).
 *
 *   GET  ?path=<slug>/<email id>/<n>-<name>   a link to the private file
 *        that works for one minute.
 *   PUT  ?path=…   local preview only (no database): keeps the file in
 *        memory so the import can be tried end to end.
 */

import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, isAdmin } from "@/lib/supabase/server";
import { demoFiles } from "@/lib/cosec/demo-store";
import { FILE_PATH } from "@/lib/cosec/edit";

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
  if (!(await isAdmin())) return Response.json({ error: "Only the Founders Doc team can open files for now." }, { status: 403 });
  const db = await createClient();
  const { data, error } = await db.storage.from("cosec-files").createSignedUrl(path, 60);
  if (error || !data?.signedUrl) return Response.json({ error: "That file could not be found." }, { status: 404 });
  return Response.redirect(data.signedUrl, 302);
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
