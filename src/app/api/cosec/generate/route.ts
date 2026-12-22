import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { DEMO_COSEC } from "@/lib/cosec/demo";
import { demoClient, previewAsClient } from "@/lib/cosec/demo-store";
import { loadCompany } from "@/lib/cosec/load";
import { fillPrecedent } from "@/lib/cosec/precedent-fill";
import type { CosecCompany } from "@/lib/cosec/types";

/**
 * POST /api/cosec/generate (0426) {slug, id, values} → the precedent filled in for that client, as a Word file.
 * Founders Doc admins only. The company is read with the admin's own login (row-level security), the template
 * from private/cosec-templates. Nothing is stored: the file goes straight back to the page, which shows it as
 * the preview and downloads it unchanged.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SLUG = /^[a-z0-9-]{1,80}$/;
const today = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

async function companyFor(slug: string): Promise<CosecCompany | null | "denied"> {
  if (!isSupabaseConfigured()) return previewAsClient() ? "denied" : demoClient(slug);
  if (!(await getUser()) || !(await isAdmin())) return "denied";
  if (slug === "demo") return DEMO_COSEC;
  return loadCompany(slug);
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { slug?: unknown; id?: unknown; values?: unknown };
  const slug = typeof b.slug === "string" && SLUG.test(b.slug) ? b.slug : "";
  const id = typeof b.id === "string" ? b.id : "";
  const values = b.values && typeof b.values === "object" ? (b.values as Record<string, string>) : {};
  if (!slug || !id) return fail("Pick a client and a document.", 400);
  const c = await companyFor(slug);
  if (c === "denied") return fail("Founders Doc team only.", 403);
  if (!c) return fail("That client could not be found.", 404);
  try {
    const out = await fillPrecedent(c, id, values, today());
    if (!out) return fail("Unknown document.", 404);
    return new NextResponse(new Uint8Array(out.file), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${out.name.replace(/"/g, "")}"`,
        "X-File-Name": encodeURIComponent(out.name),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[cosec generate]", e);
    return fail("The document could not be made. Please try again.", 500);
  }
}
