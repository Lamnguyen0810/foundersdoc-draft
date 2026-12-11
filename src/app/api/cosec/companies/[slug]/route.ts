import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, getUser, isAdmin } from "@/lib/supabase/server";
import { checkCompany, toRow } from "@/lib/cosec/validate";
import { saveDemoSelf, setDemo } from "@/lib/cosec/demo-store";
import { loadCompany } from "@/lib/cosec/load";

/**
 * Save a cosec client's file after an edit (0366). Founders Doc admins, and
 * (0375) the owner of a dashboard they made themselves by signing up. The
 * database checks again, and keeps what an owner may not change (supabase/159).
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
    if (slug !== "demo" && !saveDemoSelf(checked.company)) return Response.json({ error: "Preview only: nothing is saved without the database." }, { status: 503 });
    if (slug === "demo") setDemo(checked.company);
    return Response.json({ ok: true });
  }
  if (slug === "demo") return Response.json({ error: "This is the sample file: nothing is saved." }, { status: 503 });
  if (!(await isAdmin())) {
    const [user, current] = [await getUser(), await loadCompany(slug)];
    if (!user || current?.managed !== "self" || current.ownerId !== user.id) return Response.json({ error: "Only the Founders Doc team can change this file." }, { status: 403 });
  }

  const db = await createClient();
  let q = db.from("cosec_companies").update(toRow(checked.company)).eq("slug", slug);
  if (typeof body?.version === "string" && body.version) q = q.eq("updated_at", body.version);
  const { data, error } = await q.select("slug");
  if (error) return Response.json({ error: "Could not save." }, { status: 400 });
  if (!data?.length) return Response.json({ error: "Someone else changed this file just now. Reload the page and try again.", conflict: true }, { status: 409 });
  return Response.json({ ok: true });
}
