import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, getUser, isAdmin } from "@/lib/supabase/server";

/**
 * Who may open a client's Cosec dashboard with their own login (0383). Founders Doc admins only.
 *
 *   GET    /api/cosec/members?slug=client-slug          the list
 *   POST   /api/cosec/members   { slug, email }         add one address (nothing is emailed)
 *   DELETE /api/cosec/members   { slug, email }         take one off (the account is not deleted)
 *
 * Adding an address sends nothing: the access email goes only when "Email access" is pressed for it. The
 * database gives this table to admins only (supabase/157). With no database (local preview) the list is kept
 * in memory so the page can be tried.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SLUG = /^[a-z0-9-]{2,40}$/;
const MAX = 20;
type Member = { email: string; added: string; /** 0434: when this login last opened the dashboard (supabase/194) */ visit?: { last_at: string; visits: number } };
const preview = new Map<string, Member[]>();

async function gate() {
  if (!isSupabaseConfigured()) return null;
  if (!(await getUser())) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!(await isAdmin())) return NextResponse.json({ error: "Only the Founders Doc team can change who has access." }, { status: 403 });
  return null;
}

async function companyId(slug: string): Promise<string | null> {
  const db = await createClient();
  const { data } = await db.from("cosec_companies").select("id").eq("slug", slug).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

async function list(slug: string): Promise<Member[] | null> {
  if (!isSupabaseConfigured()) return preview.get(slug) ?? [];
  const id = await companyId(slug);
  if (!id) return null;
  const db = await createClient();
  const { data } = await db.from("cosec_members").select("email, added_at").eq("company_id", id).order("added_at");
  /* 0434: when each one last opened the dashboard (nothing until supabase/194 is run) */
  const v = await db.from("cosec_visits").select("email, last_at, visits").eq("company_id", id);
  const seen = new Map(((v.error ? [] : v.data) as Array<{ email: string; last_at: string; visits: number }>).map((x) => [x.email, { last_at: x.last_at, visits: x.visits }]));
  return ((data ?? []) as Array<{ email: string; added_at: string }>).map((m) => ({ email: m.email, added: m.added_at, visit: seen.get(m.email) }));
}

export async function GET(req: NextRequest) {
  const no = await gate();
  if (no) return no;
  const slug = (req.nextUrl.searchParams.get("slug") ?? "").toLowerCase();
  if (!SLUG.test(slug)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const members = await list(slug);
  if (!members) return NextResponse.json({ error: "No such dashboard." }, { status: 404 });
  return NextResponse.json({ members });
}

async function change(req: NextRequest, add: boolean) {
  const no = await gate();
  if (no) return no;
  const body = (await req.json().catch(() => ({}))) as { slug?: unknown; email?: unknown };
  const slug = String(body.slug ?? "").toLowerCase();
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!SLUG.test(slug)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  if (!EMAIL.test(email) || email.length > 200) return NextResponse.json({ error: "Check the email address." }, { status: 400 });
  const now = await list(slug);
  if (!now) return NextResponse.json({ error: "No such dashboard." }, { status: 404 });
  if (add && now.some((m) => m.email === email)) return NextResponse.json({ error: "That address is already on the list." }, { status: 409 });
  if (add && now.length >= MAX) return NextResponse.json({ error: `A dashboard can have up to ${MAX} logins.` }, { status: 400 });

  if (!isSupabaseConfigured()) {
    preview.set(slug, add ? [...now, { email, added: new Date().toISOString() }] : now.filter((m) => m.email !== email));
  } else {
    const id = (await companyId(slug)) as string;
    const db = await createClient();
    const { error } = add ? await db.from("cosec_members").insert({ company_id: id, email }) : await db.from("cosec_members").delete().eq("company_id", id).eq("email", email);
    if (error) return NextResponse.json({ error: "Could not save." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, members: await list(slug) });
}

export const POST = (req: NextRequest) => change(req, true);
export const DELETE = (req: NextRequest) => change(req, false);
