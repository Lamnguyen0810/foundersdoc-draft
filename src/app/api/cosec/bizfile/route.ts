import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { signupOpen } from "@/lib/cosec/load";
import { pdfLines } from "@/lib/sign/pdfjs-node";
import { parseBizfile } from "@/lib/cosec/bizfile";

/** Read an ACRA Business Profile PDF and return what it says, to check before saving (0366). Founders Doc admins only. Nothing is stored. */
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  /* 0375: also someone signed in who is making their own dashboard, while sign-up is open. */
  if (isSupabaseConfigured() && !(await isAdmin()) && !((await getUser()) && (await signupOpen()))) return Response.json({ error: "Only the Founders Doc team can add clients." }, { status: 403 });
  let file: File | null = null;
  try {
    const f = (await req.formData()).get("file");
    if (f instanceof File) file = f;
  } catch {
    return Response.json({ error: "Malformed upload." }, { status: 400 });
  }
  if (!file) return Response.json({ error: "No file received." }, { status: 400 });
  if (file.size > 10 * 1024 * 1024) return Response.json({ error: "That file is over 10 MB." }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) return Response.json({ error: "Upload the Business Profile as a PDF." }, { status: 422 });
  try {
    const lines = (await pdfLines(bytes, 8)).map((l) => l.text);
    const result = parseBizfile(lines);
    if (!result.company.name || !result.company.uen) return Response.json({ error: "That doesn't look like an ACRA Business Profile (no company name or UEN found)." }, { status: 422 });
    return Response.json({ result });
  } catch (e) {
    console.error("[cosec/bizfile]", e);
    return Response.json({ error: "That PDF could not be read." }, { status: 422 });
  }
}
