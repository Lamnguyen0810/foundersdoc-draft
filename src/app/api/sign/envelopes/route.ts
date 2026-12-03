import { NextRequest, NextResponse } from "next/server";
import { signStore } from "@/lib/sign/store";
import { createSend, type DocInput } from "@/lib/sign/service";
import { parseFields } from "@/lib/sign/fields";
import { adminEmail, who } from "@/lib/sign/http";
import { isHookConfigured } from "@/lib/sign/notify";
import { codeRequired } from "@/lib/sign/code";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { cleanChannel } from "@/lib/sign/watch";
import { esopSendProblem, type GuardHolder } from "@/lib/sign/esop-guard";

/**
 * POST /api/sign/envelopes — Founders Doc admins send documents for signing.
 * multipart/form-data: "meta" (JSON) + "file0", "file1", … (PDFs, ≤ 10 MB each)
 *   meta = { batch: boolean, message?: string,
 *            docs: [{ title, holderId?, tranche?, signers: [{ name, email, role }],
 *                     fields?: [{ position, kind: signature|date|name, page, x, y, w, h }] }] }
 *   fields = the boxes on the signature lines (fractions of the page, from top-left)
 *   controllers?: [email] (≤ 3), slackChannel?: channel ID, remindDaily?: true (0333: as FD Sign's own sends)
 *   approver?: { email } (0332) = Founders Doc approves every document first (no signature, no code),
 *            and only then does the first signer (the Director) get their link
 * Returns the signing links (also emailed through Zapier when SIGN_HOOK_URL is set).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX = 10 * 1024 * 1024;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  const admin = await adminEmail();
  if (!admin) return NextResponse.json({ error: "Founders Doc admins only." }, { status: 403 });
  const store = signStore();
  if (store === "no-secret-key") return NextResponse.json({ error: "SUPABASE_SECRET_KEY is not set in Vercel, so FD Sign cannot store documents yet." }, { status: 503 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Send the form with the files." }, { status: 400 });
  }
  let meta: { batch?: unknown; message?: unknown; docs?: unknown; cc?: unknown; approver?: unknown; controllers?: unknown; slackChannel?: unknown; remindDaily?: unknown };
  try {
    meta = JSON.parse(String(form.get("meta") ?? ""));
  } catch {
    return NextResponse.json({ error: "Bad form." }, { status: 400 });
  }
  const docsIn = Array.isArray(meta.docs) ? meta.docs : [];
  if (!docsIn.length || docsIn.length > 30) return NextResponse.json({ error: "Add 1 to 30 documents." }, { status: 400 });

  /* CC: up to 5 people who get the signed copy */
  const cc = (Array.isArray(meta.cc) ? meta.cc : [])
    .map((e) => String(e ?? "").trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 5);
  if (cc.some((e) => !EMAIL.test(e) || e.length > 200)) return NextResponse.json({ error: "One of the copy (CC) emails is not valid." }, { status: 400 });
  /* 0332 (Rachel, 3 Dec 2026): Founders Doc approves the certificates before they go to the Director */
  const apIn = meta.approver && typeof meta.approver === "object" ? String((meta.approver as { email?: unknown }).email ?? "").trim().toLowerCase() : "";
  if (apIn && (!EMAIL.test(apIn) || apIn.length > 200)) return NextResponse.json({ error: "The Founders Doc approver's email is not valid." }, { status: 400 });
  const approver = apIn ? { name: "Founders Doc", email: apIn, role: "Approver" } : null;
  /* 0333: the extras FD Sign's own sends have (the AppWorks envelopes) */
  const controllers = [...new Set((Array.isArray(meta.controllers) ? meta.controllers : []).map((e) => String(e ?? "").trim().toLowerCase()).filter(Boolean))];
  if (controllers.length > 3 || controllers.some((e) => !EMAIL.test(e) || e.length > 200)) return NextResponse.json({ error: "Status updates: up to 3 valid email addresses." }, { status: 400 });
  if (controllers.length && !(await store.controllersReady())) return NextResponse.json({ error: "Status updates are being set up (run supabase/149_fd_sign_supplements_controllers.sql)." }, { status: 503 });
  const slackChannel = cleanChannel(meta.slackChannel);
  if (slackChannel === "bad") return NextResponse.json({ error: "Slack updates: paste the channel ID (it starts with C, e.g. C0123ABCD45)." }, { status: 400 });
  const remindDaily = meta.remindDaily === true;
  const docs: DocInput[] = [];
  for (let i = 0; i < docsIn.length; i++) {
    const d = docsIn[i] as Record<string, unknown>;
    const file = form.get(`file${i}`);
    if (!(file instanceof File)) return NextResponse.json({ error: `Document ${i + 1}: no file.` }, { status: 400 });
    if (file.size > MAX) return NextResponse.json({ error: `${file.name} is over 10 MB.` }, { status: 413 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return NextResponse.json({ error: `${file.name} is not a PDF.` }, { status: 400 });
    const signersIn = Array.isArray(d.signers) ? (d.signers as Array<Record<string, unknown>>) : [];
    const signers = signersIn
      .map((s) => ({ name: String(s.name ?? "").trim().slice(0, 160), email: String(s.email ?? "").trim().toLowerCase(), role: String(s.role ?? "Signer").trim().slice(0, 80) || "Signer" }))
      .filter((s) => s.name || s.email);
    if (!signers.length || signers.length > 10) return NextResponse.json({ error: `${file.name}: add 1 to 10 signers.` }, { status: 400 });
    const bad = signers.find((s) => !s.name || !EMAIL.test(s.email));
    if (bad) return NextResponse.json({ error: `${file.name}: every signer needs a name and a valid email.` }, { status: 400 });
    const holderId = typeof d.holderId === "string" && UUID.test(d.holderId) ? d.holderId : null;
    const tranche = Number.isInteger(d.tranche) && (d.tranche as number) >= 1 && (d.tranche as number) <= 10 ? (d.tranche as number) : null;
    const fields = parseFields(d.fields, signers.length);
    docs.push({
      title: String(d.title ?? "").trim().slice(0, 200) || file.name.replace(/\.pdf$/i, ""),
      fileName: file.name.slice(0, 200),
      bytes,
      esopHolderId: holderId,
      esopTranche: tranche,
      /* 0332: the approver comes first (position 1, no boxes); everyone else moves down one */
      signers: approver ? [approver, ...signers] : signers,
      fields: approver ? fields.map((f) => ({ ...f, position: f.position + 1 })) : fields,
      ...(approver ? { order: { steps: Array.from({ length: signers.length + 1 }, (_, k) => k + 1), fill: [], approve: [[1, 2]] as Array<[number, number]> } } : {}),
      cc: [...new Set(cc)],
      ...(controllers.length ? { controllers } : {}),
      ...(slackChannel ? { slackChannel } : {}),
      ...(remindDaily ? { remindDaily } : {}),
    });
  }

  /* simulation (email_override on the holder's company): every signer goes to the FD address,
     whatever the form says, so a real holder can never get a signing link from a rehearsal */
  const holderIds = [...new Set(docs.map((d) => d.esopHolderId).filter((x): x is string => !!x))];
  if (holderIds.length && store.kind !== "memory" && isAdminClientConfigured()) {
    const db = supabaseAdmin();
    const hs = ((await db.from("esop_holders").select("id, company_id, name, email").in("id", holderIds)).data ?? []) as Array<{ id: string; company_id: string; name: string; email: string | null }>;
    const cs = hs.length ? (((await db.from("esop_companies").select("id, email_override").in("id", [...new Set(hs.map((h) => h.company_id))])).data ?? []) as Array<{ id: string; email_override: string | null }>) : [];
    const sim = cs.map((c) => c.email_override?.trim()).find(Boolean);
    /* 0337: a real (not simulated) certificate matched to a holder must go to that holder, never a test */
    if (!sim) {
      const problem = esopSendProblem(docs, new Map<string, GuardHolder>(hs.map((h) => [h.id, { name: h.name, email: h.email }])));
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }
    if (sim) for (const d of docs) {
      d.signers = d.signers.map((s) => ({ ...s, email: sim }));
      /* 0199: every copy goes to the simulation inbox too, so a test never reaches Rachel or admin */
      if (d.cc?.length) d.cc = [sim];
    }
  }

  /* 0337: where the dashboard can't be read (local tests), still refuse a matched send that looks like a test */
  if (holderIds.length && !(store.kind !== "memory" && isAdminClientConfigured())) {
    const problem = esopSendProblem(docs, null);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }

  if (docs.some((d) => d.fields.length) && !(await store.boxesReady()))
    return NextResponse.json({ error: "The signature boxes can't be saved yet: run supabase/113_fd_sign_fields.sql in Supabase, then press Send again." }, { status: 503 });

  if (cc.length && !(await store.viewersReady()))
    return NextResponse.json({ error: "Copies (CC) can't be saved yet: run supabase/115_fd_sign_copies.sql in Supabase, then press Send again." }, { status: 503 });
  if (codeRequired(store) && !(await store.codesReady()))
    return NextResponse.json({ error: "Signers must confirm an email code before signing, but that isn't set up yet: run supabase/114_fd_sign_codes.sql in Supabase, then press Send again." }, { status: 503 });

  try {
    const res = await createSend(store, {
      docs,
      batch: meta.batch === true,
      message: typeof meta.message === "string" && meta.message.trim() ? meta.message.trim().slice(0, 2000) : null,
      createdBy: admin,
      origin: req.nextUrl.origin,
      who: who(req),
    });
    return NextResponse.json({ ok: true, hook: isHookConfigured(), ...res });
  } catch (e) {
    console.error("[sign] send failed:", e);
    const m = e instanceof Error ? e.message : "";
    if (/sign_envelopes|relation/.test(m)) return NextResponse.json({ error: "FD Sign is not set up yet: run supabase/112_fd_sign.sql." }, { status: 503 });
    if (/parse|PDF|encrypt/i.test(m)) return NextResponse.json({ error: "One of the files could not be read as a PDF." }, { status: 400 });
    return NextResponse.json({ error: "Could not send for signing." }, { status: 500 });
  }
}
