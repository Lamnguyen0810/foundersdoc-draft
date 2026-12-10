import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, isAdmin } from "@/lib/supabase/server";
import { checkCompany, toRow } from "@/lib/cosec/validate";

/** Save a cosec client's file after an edit (0366). Founders Doc admins only. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isSupabaseConfigured()) return Response.json({ error: "Preview only: nothing is saved without the database." }, { status: 503 });
  if (!(await isAdmin())) return Response.json({ error: "Only the Founders Doc team can change a file." }, { status: 403 });
  const checked = checkCompany(await req.json().catch(() => null));
  if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });
  if (checked.company.slug !== slug) return Response.json({ error: "The page name cannot change here." }, { status: 400 });
  const db = await createClient();
  const { data, error } = await db.from("cosec_companies").update(toRow(checked.company)).eq("slug", slug).select("slug");
  if (error || !data?.length) return Response.json({ error: "Could not save." }, { status: 400 });
  return Response.json({ ok: true });
}
