import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { DEMO_COSEC } from "@/lib/cosec/demo";
import { demoClient, demoFiles, previewAsClient } from "@/lib/cosec/demo-store";
import { loadCompany } from "@/lib/cosec/load";
import { FILE_PATH } from "@/lib/cosec/edit";
import { extractFromBuffer, ExtractError } from "@/lib/extract";
import { agmEmail, checkWays } from "@/lib/cosec/agm-method";
import { AgmError, agmEml, createAgmLink, reviewConstitution } from "@/lib/cosec/agm-method-server";
import type { CosecCompany } from "@/lib/cosec/types";

/**
 * POST /api/cosec/agm-method (0429): the team's side of "How will the AGM be held?". Founders Doc admins only.
 *   {action: "review", slug, path | text}  read the constitution (a file on the client's Documents, or pasted
 *                                          text) and say how the AGM may be held, clause by clause. Nothing saved:
 *                                          the team confirms the options on the page, which saves them to the file.
 *   {action: "email", slug, fye, ways, to} a private link with those ways (at most 3), and the email as an unsent
 *                                          draft (.eml) from fd.documents for the team to send from Outlook.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SLUG = /^[a-z0-9-]{1,80}$/;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@<>,;"]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/i;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

async function companyFor(slug: string): Promise<{ c: CosecCompany; by: string } | null | "denied"> {
  if (!isSupabaseConfigured()) return previewAsClient() ? "denied" : { c: demoClient(slug), by: "preview" };
  const user = await getUser();
  if (!user || !(await isAdmin())) return "denied";
  const c = slug === "demo" ? DEMO_COSEC : await loadCompany(slug);
  return c ? { c, by: user.email ?? user.id } : null;
}

async function fileText(c: CosecCompany, path: string): Promise<{ text: string; doc: string }> {
  if (!FILE_PATH.test(path) || path.includes("..") || !path.startsWith(`${c.slug}/`)) throw new AgmError("That document could not be found.", 404);
  const doc = (c.data.documents ?? []).find((d) => d.path === path)?.title ?? path.split("/").pop()!.replace(/^\d+-/, "");
  let bytes: Buffer;
  if (!isSupabaseConfigured()) {
    const f = demoFiles().get(path);
    if (!f) throw new AgmError("That document could not be found.", 404);
    bytes = Buffer.from(f.bytes);
  } else {
    if (!isAdminClientConfigured()) throw new AgmError("Could not open the document.", 503);
    const r = await supabaseAdmin().storage.from("cosec-files").download(path);
    if (r.error || !r.data) throw new AgmError("That document could not be found.", 404);
    bytes = Buffer.from(await r.data.arrayBuffer());
  }
  try {
    const x = await extractFromBuffer(bytes, doc);
    return { text: x.text, doc };
  } catch (e) {
    throw new AgmError(e instanceof ExtractError ? e.message : "Could not read that document. Paste the constitution's text instead.");
  }
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { action?: unknown; slug?: unknown; path?: unknown; text?: unknown; fye?: unknown; ways?: unknown; to?: unknown };
  const slug = typeof b.slug === "string" && SLUG.test(b.slug) ? b.slug : "";
  if (!slug) return fail("Pick a client first.", 400);
  const who = await companyFor(slug);
  if (who === "denied") return fail("Founders Doc team only.", 403);
  if (!who) return fail("That client could not be found.", 404);
  const { c, by } = who;
  try {
    if (b.action === "review") {
      const pasted = typeof b.text === "string" ? b.text.slice(0, 400_000) : "";
      const src = pasted.trim() ? { text: pasted, doc: "Pasted text" } : typeof b.path === "string" ? await fileText(c, b.path) : null;
      if (!src) return fail("Choose the constitution from Documents, or paste its text.", 400);
      const review = await reviewConstitution(c, src.text, src.doc);
      return NextResponse.json({ review }, { headers: { "Cache-Control": "no-store" } });
    }
    if (b.action === "email") {
      const fye = typeof b.fye === "string" && ISO.test(b.fye) ? b.fye : "";
      if (!fye) return fail("Choose the financial year.", 400);
      const ways = checkWays(b.ways);
      const to = (typeof b.to === "string" ? b.to : "")
        .split(/[,;\s]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      if (!to.length || to.length > 6 || !to.every((x) => EMAIL.test(x))) return fail("Add the client's or cosec's email address (up to 6, separated by commas).", 400);
      const token = await createAgmLink(slug, fye, ways, by);
      const link = `${req.nextUrl.origin}/cosec/agm/${token}`;
      const mail = agmEmail(c, fye, ways, link);
      return NextResponse.json({ link, subject: mail.subject, html: mail.html, eml: agmEml({ to: to.join(", "), ...mail }) }, { headers: { "Cache-Control": "no-store" } });
    }
    return fail("Unknown action.", 400);
  } catch (e) {
    if (e instanceof AgmError) return fail(e.message, e.status);
    return fail(e instanceof Error && /Tick at least one/.test(e.message) ? e.message : "That did not work. Please try again.", 500);
  }
}
