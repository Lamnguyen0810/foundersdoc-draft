import { NextResponse } from "next/server";
import { FcError, fcDelete, fcOpen, fcSave, fcUploadStart, fcView } from "@/lib/cosec/factcheck";

/** 0413: the Cosec fact-check page's server. GET everything; POST save / upload / open / delete. */

export const dynamic = "force-dynamic";

function fail(e: unknown) {
  if (e instanceof FcError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error("[cosec/factcheck]", e);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export async function GET(req: Request) {
  try {
    return NextResponse.json(await fcView(new URL(req.url).searchParams.get("t")), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    switch (body.action) {
      case "upload":
        return NextResponse.json(await fcUploadStart(body));
      case "save":
        return NextResponse.json(await fcSave(body));
      case "open":
        return NextResponse.json(await fcOpen(body.t, body.path));
      case "delete":
        return NextResponse.json(await fcDelete(body.t, body.id));
      default:
        throw new FcError("Unknown action.");
    }
  } catch (e) {
    return fail(e);
  }
}
