import { NextRequest, NextResponse } from "next/server";
import { cleanChannel } from "@/lib/sign/watch";
import { createSend, discardDraft } from "@/lib/sign/service";
import { cleanApprovals, cleanSteps } from "@/lib/sign/order";
import { parseFields } from "@/lib/sign/fields";
import { who } from "@/lib/sign/http";
import { isHookConfigured } from "@/lib/sign/notify";
import { codeRequired } from "@/lib/sign/code";
import { allowance, blockReason } from "@/lib/sign/allowance";
import { NEW_FIELD_KINDS } from "@/lib/sign/store";
import { ctx, fail, UUID } from "../common";
import { senderStep } from "@/lib/sign/slack";
import { phoneChannels } from "@/lib/sign/phone";
import { CHANNEL_TEXT, normalisePhone, type CodeChannel } from "@/lib/sign/phone-format";

/**
 * POST /api/fd-sign/send — anyone with an FD AI account sends their own PDF for signing.
 * multipart/form-data: "file" (PDF, ≤ 10 MB) + "meta" (JSON):
 *   { title, message?, folderId?, signers: [{ name, email, role? }] (1–10, in signing order),
 *     cc?: [email] (≤ 5), fields: [{ position, kind: signature|date|name, page, x, y, w, h }],
 *     controllers?: [email] (≤ 3, 0296: key controllers, a status email each time someone signs),
 *     slackChannel?: Slack channel ID (0321: who opened it, signed, … posted there),
 *     steps?: [1, 1, 1, 1, 2] (0304: the same number signs at the same time), fillOnly?: [5] (positions: no signature,
 *     text / date boxes only), remindDaily?: true (a reminder each day to whoever's turn it is),
 *     supplements?: [line] (≤ 10, 0296: supplemental documents already inserted in the PDF, for the audit trail) }
 * Every signer needs at least one signature box. Signers confirm an email code before signing.
 * Never touches ESOP: no holder link, owner_id set (SQL 119), nothing posted to Slack.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX = 10 * 1024 * 1024;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function POST(req: NextRequest) {
  const c = await ctx();
  if (c instanceof NextResponse) return c;
  const { me, store } = c;

  /* real emails must be able to go out (the signing link and the code travel by email only) */
  if (store.kind !== "memory" && !isHookConfigured()) return NextResponse.json({ error: "Sending is switched off for a moment. Please try again later." }, { status: 503 });
  if (codeRequired(store) && !(await store.codesReady())) return NextResponse.json({ error: "FD Sign is being set up (run supabase/114_fd_sign_codes.sql)." }, { status: 503 });

  /* 0223: the daily Beta limit, or (FD_SIGN_PRICING=on) the month's plan from the FD AI membership */
  const allow = await allowance(me, store);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Send the form with the file." }, { status: 400 });
  }
  let meta: Record<string, unknown>;
  try {
    meta = JSON.parse(String(form.get("meta") ?? ""));
  } catch {
    return NextResponse.json({ error: "Bad form." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Add the document (PDF)." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "The file is over 10 MB." }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return NextResponse.json({ error: "Please upload a PDF. (Word: save it as PDF first.)" }, { status: 400 });

  const signers = (Array.isArray(meta.signers) ? (meta.signers as Array<Record<string, unknown>>) : [])
    .map((s) => ({
      name: String(s?.name ?? "").trim().slice(0, 160),
      email: String(s?.email ?? "").trim().toLowerCase(),
      role: String(s?.role ?? "").trim().slice(0, 80) || "Signer",
      /* 0222: the signing code by WhatsApp or SMS (checked below) */
      channel: (["whatsapp", "sms"].includes(String(s?.channel)) ? String(s?.channel) : "email") as CodeChannel,
      phone: normalisePhone(String(s?.phone ?? "")),
    }))
    .filter((s) => s.name || s.email);
  if (!signers.length || signers.length > 10) return NextResponse.json({ error: "Add 1 to 10 people to sign." }, { status: 400 });
  if (signers.some((s) => !s.name || !EMAIL.test(s.email) || s.email.length > 200)) return NextResponse.json({ error: "Every person needs a name and a valid email." }, { status: 400 });
  if (new Set(signers.map((s) => s.email)).size !== signers.length) return NextResponse.json({ error: "Each person needs their own email address." }, { status: 400 });

  /* 0236: WhatsApp / SMS codes are a premium-plan feature (Sign Standard and up); the Beta keeps them all */
  const offered = !allow.live || allow.premium ? phoneChannels() : [];
  const byPhone = signers.filter((s) => s.channel !== "email");
  if (byPhone.length && allow.live && !allow.premium && phoneChannels().length)
    return NextResponse.json({ error: "WhatsApp and SMS codes come with Sign Standard, Sign Business, FD AI Pro and Unlimited. Choose email for the code, or upgrade.", upgrade: true }, { status: 403 });
  if (byPhone.some((s) => !offered.includes(s.channel))) return NextResponse.json({ error: "Codes by WhatsApp or SMS aren't switched on right now. Choose email for the code." }, { status: 400 });
  const noPhone = byPhone.find((s) => !s.phone);
  if (noPhone) return NextResponse.json({ error: `${noPhone.name}: add a mobile number with the country code (e.g. +65 9123 4567) for the ${CHANNEL_TEXT[noPhone.channel]} code.` }, { status: 400 });
  /* 0403: a draft is never blocked (it uses no envelope), so a sender with none left can save the
     request, buy envelopes and send it. buy = they can buy envelopes (no monthly plan). */
  const blocked = meta.draft === true ? null : blockReason(allow);
  if (blocked) return NextResponse.json({ error: blocked, upgrade: allow.live, buy: allow.per === "free" || allow.per === "envelopes" }, { status: 429 });
  if (byPhone.length && !(await store.phoneReady())) return NextResponse.json({ error: "Phone codes are being set up (run supabase/130_fd_sign_phone_codes.sql). Choose email for now." }, { status: 503 });

  const cc = [...new Set((Array.isArray(meta.cc) ? meta.cc : []).map((e) => String(e ?? "").trim().toLowerCase()).filter(Boolean))];
  if (cc.length > 5 || cc.some((e) => !EMAIL.test(e) || e.length > 200)) return NextResponse.json({ error: "Up to 5 valid emails can get a copy." }, { status: 400 });
  if (cc.length && !(await store.viewersReady())) return NextResponse.json({ error: "Copies are being set up (run supabase/115_fd_sign_copies.sql)." }, { status: 503 });

  /* 0296: key controllers (status emails after each signature) and the supplemental documents inserted */
  const controllers = [...new Set((Array.isArray(meta.controllers) ? meta.controllers : []).map((e) => String(e ?? "").trim().toLowerCase()).filter(Boolean))];
  if (controllers.length > 3 || controllers.some((e) => !EMAIL.test(e) || e.length > 200)) return NextResponse.json({ error: "Status updates: up to 3 valid email addresses." }, { status: 400 });
  if (controllers.length && !(await store.controllersReady())) return NextResponse.json({ error: "Status updates are being set up (run supabase/149_fd_sign_supplements_controllers.sql)." }, { status: 503 });
  /* 0321: a Slack channel for this request's progress (optional) */
  const slackChannel = cleanChannel(meta.slackChannel);
  if (slackChannel === "bad") return NextResponse.json({ error: "Slack updates: paste the channel ID (it starts with C, e.g. C0123ABCD45)." }, { status: 400 });
  const supplements = (Array.isArray(meta.supplements) ? meta.supplements : [])
    .map((l) => String(l ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 10);

  /* 0304: signing at the same time (steps) and people who only fill in (no signature) */
  const steps = meta.steps === undefined ? signers.map((_, i) => i + 1) : cleanSteps(meta.steps, signers.length);
  if (!steps) return NextResponse.json({ error: "The signing order isn't valid. Please check the People step." }, { status: 400 });
  const fill = [...new Set((Array.isArray(meta.fillOnly) ? meta.fillOnly : []).map(Number))].filter((p) => Number.isInteger(p) && p >= 1 && p <= signers.length);
  /* 0308: [approver, signer] positions: approves first, then that signer gets their link */
  const approve = cleanApprovals(meta.approve, steps, fill);
  if (!approve) return NextResponse.json({ error: "Approvals: each approver approves one person who signs, and comes before them or at the same time." }, { status: 400 });
  const approvers = new Set(approve.map(([a]) => a));
  /* 0309: for these signers one approval is enough */
  const anyOf = [...new Set((Array.isArray(meta.approveAny) ? meta.approveAny : []).map(Number))].filter((t) => approve.some(([, x]) => x === t));
  /* 0319: approvers who also sign (their signature is their approval) */
  const signs = [...new Set((Array.isArray(meta.approveSign) ? meta.approveSign : []).map(Number))].filter((a) => approvers.has(a));
  const remindDaily = meta.remindDaily === true;
  /* 0305: save as a draft (SQL 150), send later from the document page */
  const draft = meta.draft === true;
  /* 0310: saved from "Edit draft": this replaces that draft (checked: mine, and still a draft) */
  const replaces = typeof meta.replaces === "string" && UUID.test(meta.replaces) ? meta.replaces : null;
  if (replaces) {
    const o = await store.ownerOf(replaces);
    const old = o?.owner_id === me.id ? await store.envelope(replaces) : null;
    if (!old || old.status !== "draft") return NextResponse.json({ error: "That draft has already been sent or discarded. Please start a new request." }, { status: 409 });
  }

  const fields = parseFields(meta.fields, signers.length);
  for (let i = 0; i < signers.length; i++) {
    const mine = fields.filter((f) => f.position === i + 1);
    if (approvers.has(i + 1) && !signs.includes(i + 1)) {
      if (mine.length) return NextResponse.json({ error: `${signers[i].name} only approves: remove their boxes from the document.` }, { status: 400 });
    } else if (fill.includes(i + 1)) {
      if (!mine.some((f) => f.kind === "text" || f.kind === "date" || f.kind === "checkbox" || f.kind === "name"))
        return NextResponse.json({ error: `${signers[i].name} fills in only: add a text or date box for them on the document.` }, { status: 400 });
      if (mine.some((f) => f.kind === "signature" || f.kind === "initials"))
        return NextResponse.json({ error: `${signers[i].name} fills in only: remove their signature and initials boxes.` }, { status: 400 });
    } else if (!mine.some((f) => f.kind === "signature")) return NextResponse.json({ error: `${signers[i].name} needs a signature box on the document.` }, { status: 400 });
  }
  if (!(await store.boxesReady())) return NextResponse.json({ error: "FD Sign is being set up (run supabase/113_fd_sign_fields.sql)." }, { status: 503 });
  if (fields.some((f) => NEW_FIELD_KINDS.has(f.kind)) && !(await store.fieldsV2Ready()))
    return NextResponse.json({ error: "Initials, text boxes and checkboxes are being set up (run supabase/120_fd_sign_more_fields.sql). Signature, date and name boxes work now." }, { status: 503 });

  let folderId: string | null = null;
  if (typeof meta.folderId === "string" && meta.folderId) {
    if (!UUID.test(meta.folderId) || !(await store.folders(me.id)).some((f) => f.id === meta.folderId)) return NextResponse.json({ error: "That folder doesn't exist." }, { status: 400 });
    folderId = meta.folderId;
  }

  const title = String(meta.title ?? "").trim().slice(0, 200) || file.name.replace(/\.pdf$/i, "").slice(0, 200) || "Document";
  const message = typeof meta.message === "string" && meta.message.trim() ? meta.message.trim().slice(0, 2000) : null;
  /* 0199: the sender's name as typed on the last step (signers see "<name> sent you a document"); else the account name */
  const typedName = typeof meta.senderName === "string" ? meta.senderName.replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 80) : "";
  const senderName = typedName.length >= 2 ? typedName : me.name;
  try {
    const res = await createSend(store, {
      docs: [{ title, fileName: file.name.slice(0, 200) || "document.pdf", bytes, esopHolderId: null, esopTranche: null, signers, cc, controllers, slackChannel, supplements, order: { steps, fill, approve, anyOf, signs }, remindDaily, fields }],
      batch: false,
      message,
      createdBy: me.email,
      origin: req.nextUrl.origin,
      who: who(req),
      owner: { id: me.id, email: me.email, name: senderName, folderId },
      draft,
    });
    /* 0310: the edited draft replaces the old one (the new one is saved first, so nothing is lost) */
    if (replaces) await discardDraft(store, me.id, replaces, who(req)).catch((e) => console.error("[fd-sign] replacing a draft:", e));
    /* 0305: saved, not sent: nobody is emailed */
    if (draft) return NextResponse.json({ ok: true, id: res.envelopeIds[0], draft: true });
    const first = res.links[0];
    /* 0221: "📤 <name> sent a signing request to N signers" (no title or names) */
    await senderStep(senderName, me.email, "sent", { signers: signers.length }).catch(() => undefined);
    return NextResponse.json({
      ok: true,
      id: res.envelopeIds[0],
      emailedTo: first?.emailed ? first.name : null,
      /* local preview only (no emails): the link to try the signing page */
      previewLink: store.kind === "memory" ? first?.link : undefined,
      today: allow.used + 1,
      limit: allow.limit,
    });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (/sign_envelopes_status_check|violates check constraint/i.test(m)) return NextResponse.json({ error: "Drafts are being set up (run supabase/150_fd_sign_drafts.sql)." }, { status: 503 });
    if (/parse|PDF|encrypt/i.test(m)) return NextResponse.json({ error: "This PDF could not be read. If it has a password, remove it and try again." }, { status: 400 });
    return fail(e, "send");
  }
}
