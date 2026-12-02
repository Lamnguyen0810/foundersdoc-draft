import { NextRequest, NextResponse } from "next/server";
import { esopSource } from "@/lib/sign/esop";
import { pdfCells } from "@/lib/sign/pdfjs-node";
import { parseCertificateCells, type PriorCertificate } from "@/lib/sign/prior-certificate";
import { adminEmail } from "@/lib/sign/http";

/**
 * POST /api/sign/esop/previous { holderId } — admin (0329): read the holder's earlier Option
 * Certificate on the ESOP dashboard for what the Letter of Grant does not have: the nationality
 * (and the full legal name and ID number, to check). Latest tranche first; a certificate that is
 * someone else's (a misnamed upload) is skipped, never used.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  if (!(await adminEmail())) return NextResponse.json({ error: "Founders Doc admins only." }, { status: 403 });
  const src = esopSource();
  if (!src) return NextResponse.json({ error: "SUPABASE_SECRET_KEY is not set." }, { status: 503 });
  const { holderId } = (await req.json().catch(() => ({}))) as { holderId?: string };
  if (!holderId || !UUID.test(holderId)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  try {
    const files = await src.certificates(holderId, 4);
    if (!files.length) return NextResponse.json({ error: "No earlier Option Certificate on file for this holder." }, { status: 404 });
    const { name, legalName, director, contact } = await src.holderNames(holderId);
    let best: (PriorCertificate & { tranche: number | null }) | null = null;
    let skipped = 0;
    for (const f of files) {
      const r = parseCertificateCells((await pdfCells(f.bytes, 1)).map((x) => x.cells), { expectNames: [name, legalName], avoidNames: [director, contact] });
      if (!r.legalName) {
        skipped++;
        continue;
      }
      if (!best || (!best.nationality && r.nationality)) best = { ...r, tranche: f.tranche };
      if (best.nationality) break;
    }
    if (!best) return NextResponse.json({ error: "The Option Certificates on file don't show this holder's name as text: check them by hand." }, { status: 422 });
    if (skipped) best.warnings.push(`${skipped} certificate${skipped === 1 ? "" : "s"} on file ${skipped === 1 ? "is" : "are"} for someone else (misnamed upload): check this holder's Files.`);
    return NextResponse.json(best);
  } catch (e) {
    console.error("[sign] previous certificate read failed:", e);
    return NextResponse.json({ error: "Could not read the earlier certificate." }, { status: 500 });
  }
}
