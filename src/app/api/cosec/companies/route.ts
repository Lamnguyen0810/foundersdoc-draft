import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, isAdmin } from "@/lib/supabase/server";
import { checkCompany, toRow } from "@/lib/cosec/validate";

/** Add a cosec client (0366). Founders Doc admins only; the database checks again (157). */
export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) return Response.json({ error: "Preview only: nothing is saved without the database." }, { status: 503 });
  if (!(await isAdmin())) return Response.json({ error: "Only the Founders Doc team can add clients." }, { status: 403 });
  const checked = checkCompany(await req.json().catch(() => null));
  if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });
  const db = await createClient();
  const { error } = await db.from("cosec_companies").insert(toRow(checked.company));
  if (error) return Response.json({ error: /duplicate|unique/i.test(error.message) ? "A client with that page name already exists." : "Could not save." }, { status: 400 });
  return Response.json({ slug: checked.company.slug });
}
