import { NextRequest, NextResponse } from "next/server";
import { KycError, kycDelete, kycFinish, kycOpen, kycStart, kycView } from "@/lib/cosec/kyc";

/**
 * /api/cosec/kyc (0412): the locked KYC section. Founders Doc admins only; the files, opening, adding and
 * deleting need the special access too (lib/cosec/kyc.ts). Every add, open and delete is logged.
 *   GET  ?slug=…                                        count (+ files and log with access)
 *   POST {slug, action: "start", name, size}            a signed upload address
 *   POST {slug, action: "finish", path, name, kind, person, size}
 *   POST {slug, action: "open" | "delete", id}
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (e: unknown) => {
  const k = e instanceof KycError ? e : null;
  if (!k) console.error("[cosec kyc]", e);
  return NextResponse.json({ error: k?.message ?? "Something went wrong. Please try again." }, { status: k?.status ?? 500, headers: { "Cache-Control": "no-store" } });
};

export async function GET(req: NextRequest) {
  try {
    return NextResponse.json(await kycView(req.nextUrl.searchParams.get("slug") ?? ""), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const slug = String(b.slug ?? "");
  try {
    if (b.action === "start") return NextResponse.json(await kycStart(slug, b));
    if (b.action === "finish") return NextResponse.json(await kycFinish(slug, b));
    if (b.action === "open") return NextResponse.json(await kycOpen(slug, b.id), { headers: { "Cache-Control": "no-store" } });
    if (b.action === "delete") return NextResponse.json(await kycDelete(slug, b.id));
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (e) {
    return fail(e);
  }
}
