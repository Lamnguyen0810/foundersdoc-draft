import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, isAdmin } from "@/lib/supabase/server";
import { checkCompany, toRow } from "@/lib/cosec/validate";
import { setDemo } from "@/lib/cosec/demo-store";

/**
 * Save a cosec client's file after an edit (0366). Founders Doc admins only.
 * 0368: the save carries the `version` (updated_at) the page was read at and
 * is refused if someone else saved in between, so one change never quietly
 * wipes out another. With no database (local preview), the demo file is kept
 * in memory instead.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as { version?: unknown } | null;
  const checked = checkCompany(body);
  if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });
  if (checked.company.slug !== slug) return Response.json({ error: "The page name cannot change here." }, { status: 400 });

  if (!isSupabaseConfigured()) {
    if (slug !== "demo") return Response.json({ error: "Preview only: nothing is saved without the database." }, { status: 503 });
    setDemo(checked.company);
    return Response.json({ ok: true });
  }
  if (slug === "demo") return Response.json({ error: "This is the sample file: nothing is saved." }, { status: 503 });
  if (!(await isAdmin())) return Response.json({ error: "Only the Founders Doc team can change a file." }, { status: 403 });

  const db = await createClient();
  let q = db.from("cosec_companies").update(toRow(checked.company)).eq("slug", slug);
  if (typeof body?.version === "string" && body.version) q = q.eq("updated_at", body.version);
  const { data, error } = await q.select("slug");
  if (error) return Response.json({ error: "Could not save." }, { status: 400 });
  if (!data?.length) return Response.json({ error: "Someone else changed this file just now. Reload the page and try again.", conflict: true }, { status: 409 });
  return Response.json({ ok: true });
}
