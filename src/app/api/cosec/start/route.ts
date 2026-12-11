/**
 * /api/cosec/start (0375): make my own company dashboard.
 *
 *   POST { name, fye, uen?, incorporated?, companyType?, registeredOffice?, data?, agree: true }
 *        → { slug }
 *
 * Anyone signed in, ONE dashboard per account, and only while sign-up is
 * open. Until then only a Founders Doc admin can use it. Both rules are the
 * database's (supabase/159, cosec_start): this route only passes the form on.
 */

import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, getUser } from "@/lib/supabase/server";
import { demoSelf } from "@/lib/cosec/demo-store";
import { checkStart, previewSlug, startCompany } from "@/lib/cosec/start";

export const runtime = "nodejs";

const todaySg = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);

export async function POST(req: NextRequest) {
  const checked = checkStart(await req.json().catch(() => null), todaySg());
  if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });
  const i = checked.input;

  if (!isSupabaseConfigured()) {
    const list = demoSelf();
    const slug = previewSlug(i.name, list.length + 1);
    list.push({ ...startCompany(i, slug, "preview-owner"), version: new Date().toISOString() });
    return Response.json({ slug });
  }

  if (!(await getUser())) return Response.json({ error: "Sign in first." }, { status: 401 });
  const db = await createClient();
  const { data, error } = await db.rpc("cosec_start", { p_name: i.name, p_fye: i.fye, p_uen: i.uen ?? null, p_incorporated: i.incorporated ?? null, p_company_type: i.companyType ?? null, p_office: i.registeredOffice ?? null, p_data: i.data });
  if (error) {
    if (error.code === "23505") return Response.json({ error: "This account already has a dashboard.", have: true }, { status: 409 });
    if (error.code === "42501") return Response.json({ error: "Sign-up is not open yet." }, { status: 403 });
    console.error("[cosec/start]", error.code, error.message);
    return Response.json({ error: "Your dashboard could not be made. Please try again." }, { status: 400 });
  }
  if (typeof data !== "string" || !data) return Response.json({ error: "Your dashboard could not be made. Please try again." }, { status: 400 });
  return Response.json({ slug: data });
}
