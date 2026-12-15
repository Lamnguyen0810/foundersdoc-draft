import { NextRequest, NextResponse } from "next/server";
import { adminAction, canManage } from "@/lib/booking/admin";
import { fail, origin } from "../common";

/** POST /api/booking/admin { action: "settings" | "type" | "cancel" | "refund" | "disconnect", … } (0393). Admins only. */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!(await canManage())) return NextResponse.json({ error: "Not found." }, { status: 404 });
  try {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return NextResponse.json(await adminAction(b, origin(req.nextUrl.origin)));
  } catch (e) {
    return fail(e);
  }
}
