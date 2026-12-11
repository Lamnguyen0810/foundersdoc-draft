/**
 * /api/cosec/emails (0374): put one email on a client's dashboard, or change
 * who may see it. Founders Doc admins only.
 *
 *   POST   { slug, email }       the email's text and the NAMES of its
 *                                attachments (the files themselves go
 *                                straight to private storage afterwards, so
 *                                nothing large passes through here).
 *                                Answers { email } when kept, { refused }
 *                                when a blocked party sent it, { duplicate }
 *                                when it is already there.
 *   PATCH  { slug, id, visibility }   "client" or "team". A locked email
 *                                (it mentions a blocked party) stays "team".
 *   PATCH  { slug, recheck: true }    0378: sort the emails already there
 *                                again by today's rules (the client's
 *                                addresses or the blocked list changed).
 *                                Answers what changed, so the page can move
 *                                the documents with their emails.
 *   DELETE { slug, id }          0377: take an email off the dashboard, with
 *                                the files that came with it (one added to
 *                                the wrong client, or a test). The mailbox
 *                                it came from is not touched.
 *
 * The blocked rule is checked here AND by the database (supabase/158), so a
 * mistake in one place cannot let such an email through.
 */

import { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, isAdmin } from "@/lib/supabase/server";
import { demoClient, demoEmails, demoFiles } from "@/lib/cosec/demo-store";
import { BY_HAND, classifyEmail, resort, safeFileName, withoutChannels, type CosecEmail, type EmailAttachment, type Party } from "@/lib/cosec/emails";
import { FILE_PATH } from "@/lib/cosec/edit";
import { EMAIL_COLUMNS, blockedList, emailsFor, toEmail, type EmailRow } from "@/lib/cosec/emails-store";
import { loadCompany } from "@/lib/cosec/load";

export const runtime = "nodejs";

const SLUG = /^[a-z0-9-]{2,40}$/;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const party = (v: unknown): Party | null => {
  const p = v as { name?: unknown; email?: unknown } | null;
  const email = text(p?.email, 254).trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+$/.test(email) ? { name: text(p?.name, 120).trim() || undefined, email } : null;
};
const parties = (v: unknown) => (Array.isArray(v) ? v.slice(0, 60).map(party).filter((p): p is Party => !!p) : []);
export async function POST(req: NextRequest) {
  const live = isSupabaseConfigured();
  if (live && !(await isAdmin())) return Response.json({ error: "Only the Founders Doc team can add emails." }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { slug?: unknown; email?: Record<string, unknown> } | null;
  const slug = typeof body?.slug === "string" && SLUG.test(body.slug) ? body.slug : "";
  const e = body?.email;
  const from = party(e?.from);
  const sentAt = new Date(text(e?.sentAt, 40));
  if (!slug || !e || !from || Number.isNaN(sentAt.getTime())) return Response.json({ error: "That file does not look like an email." }, { status: 400 });

  const company = live ? await loadCompany(slug) : demoClient(slug);
  if (!company || company.slug !== slug) return Response.json({ error: "That client could not be opened." }, { status: 404 });

  const email: CosecEmail = {
    id: crypto.randomUUID(),
    messageId: text(e.messageId, 300).trim() || `${sentAt.toISOString()}|${from.email}|${text(e.subject, 200)}`,
    sentAt: sentAt.toISOString(),
    subject: text(e.subject, 400).trim(),
    from,
    /* 0378: Founders Doc's own Slack channel addresses are not people; they are not kept. */
    to: withoutChannels(parties(e.to)),
    cc: withoutChannels(parties(e.cc)),
    body: text(e.body, 200_000),
    attachments: [],
    visibility: "team",
  };
  const verdict = classifyEmail(email, company.data.clientEmails ?? [], await blockedList());
  if (verdict.action === "refuse") return Response.json({ refused: true, reason: verdict.reason });
  email.visibility = verdict.visibility;
  email.locked = verdict.locked;
  email.reason = verdict.reason;
  email.attachments = (Array.isArray(e.attachments) ? e.attachments.slice(0, 40) : []).map((a, i) => {
    const x = a as { name?: unknown; size?: unknown; type?: unknown };
    const name = safeFileName(text(x.name, 200));
    return { name, size: Number(x.size) || 0, type: text(x.type, 100) || "application/octet-stream", path: `${slug}/${email.id}/${i + 1}-${name}` };
  });

  if (!live) {
    const list = demoEmails();
    if (list.some((x) => (x as CosecEmail & { slug?: string }).slug === slug && x.messageId === email.messageId)) return Response.json({ duplicate: true });
    list.push({ ...email, slug } as CosecEmail);
    return Response.json({ email });
  }

  const db = await createClient();
  const { data: co } = await db.from("cosec_companies").select("id").eq("slug", slug).maybeSingle();
  if (!co) return Response.json({ error: "That client could not be opened." }, { status: 404 });
  const { data, error } = await db
    .from("cosec_emails")
    .insert({
      id: email.id,
      company_id: (co as { id: string }).id,
      message_id: email.messageId,
      sent_at: email.sentAt,
      subject: email.subject,
      from_name: email.from.name ?? null,
      from_email: email.from.email,
      to_list: email.to,
      cc_list: email.cc,
      body: email.body,
      attachments: email.attachments,
      visibility: email.visibility,
      locked: !!email.locked,
      reason: email.reason ?? null,
    })
    .select(EMAIL_COLUMNS)
    .maybeSingle();
  if (error?.code === "23505") return Response.json({ duplicate: true });
  if (error?.code === "42501" && /blocked/i.test(error.message)) return Response.json({ refused: true, reason: "Sent by a blocked party: never on the dashboard." });
  if (error || !data) return Response.json({ error: "Could not save that email." }, { status: 400 });
  return Response.json({ email: toEmail(data as unknown as EmailRow) });
}

export async function PATCH(req: NextRequest) {
  const live = isSupabaseConfigured();
  if (live && !(await isAdmin())) return Response.json({ error: "Only the Founders Doc team can change this." }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { slug?: unknown; id?: unknown; visibility?: unknown; recheck?: unknown } | null;
  if (body?.recheck === true) return recheck(typeof body.slug === "string" && SLUG.test(body.slug) ? body.slug : "", live);
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : "";
  const visibility = body?.visibility === "client" ? "client" : body?.visibility === "team" ? "team" : "";
  if (!id || !visibility) return Response.json({ error: "Nothing to change." }, { status: 400 });

  if (!live) {
    const e = demoEmails().find((x) => x.id === id);
    if (!e) return Response.json({ error: "That email is no longer there." }, { status: 404 });
    if (e.locked && visibility === "client") return Response.json({ error: "This email mentions a blocked party: it can never be shown to the client." }, { status: 409 });
    e.visibility = visibility;
    e.reason = BY_HAND[visibility];
    return Response.json({ ok: true });
  }
  const db = await createClient();
  const { data: was } = await db.from("cosec_emails").select("locked").eq("id", id).maybeSingle();
  if (!was) return Response.json({ error: "That email is no longer there." }, { status: 404 });
  if ((was as { locked: boolean }).locked && visibility === "client") return Response.json({ error: "This email mentions a blocked party: it can never be shown to the client." }, { status: 409 });
  const { error } = await db.from("cosec_emails").update({ visibility, reason: BY_HAND[visibility] }).eq("id", id);
  if (error) return Response.json({ error: "Could not save." }, { status: 400 });
  return Response.json({ ok: true });
}

/** 0378: "Check again". Only what the rules say must change is touched; a choice made by hand is left alone. */
async function recheck(slug: string, live: boolean) {
  if (!slug) return Response.json({ error: "Nothing to check." }, { status: 400 });
  const company = live ? await loadCompany(slug) : demoClient(slug);
  if (!company || company.slug !== slug) return Response.json({ error: "That client could not be opened." }, { status: 404 });
  const emails = await emailsFor(slug);
  const plan = resort(emails, company.data.clientEmails ?? [], await blockedList());
  const changed: { id: string; visibility: "client" | "team" | "removed" }[] = [];
  const paths = (e: CosecEmail) => e.attachments.map((a) => a.path ?? "").filter((p) => FILE_PATH.test(p) && p.startsWith(`${slug}/${e.id}/`));

  if (!live) {
    const list = demoEmails();
    for (const step of plan) {
      const i = list.findIndex((x) => x.id === step.id);
      if (i < 0) continue;
      if (step.action === "remove") {
        for (const p of paths(list[i])) demoFiles().delete(p);
        list.splice(i, 1);
        changed.push({ id: step.id, visibility: "removed" });
      } else {
        Object.assign(list[i], { visibility: step.visibility, locked: step.locked || undefined, reason: step.reason, to: step.to, cc: step.cc });
        changed.push({ id: step.id, visibility: step.visibility });
      }
    }
    return Response.json({ checked: emails.length, changed });
  }

  const db = await createClient();
  let failed = 0;
  for (const step of plan) {
    const was = emails.find((x) => x.id === step.id);
    if (!was) continue;
    if (step.action === "remove") {
      /* Sent by a party that is blocked now: it may not stay on the dashboard at all. */
      const { data: gone, error } = await db.from("cosec_emails").delete().eq("id", step.id).select("id");
      if (error || !gone?.length) {
        failed += 1;
        continue;
      }
      const files = paths(was);
      if (files.length) await db.storage.from("cosec-files").remove(files);
      changed.push({ id: step.id, visibility: "removed" });
    } else {
      const { error } = await db.from("cosec_emails").update({ visibility: step.visibility, locked: step.locked, reason: step.reason ?? null, to_list: step.to, cc_list: step.cc }).eq("id", step.id);
      if (error) failed += 1;
      else changed.push({ id: step.id, visibility: step.visibility });
    }
  }
  return Response.json({ checked: emails.length, changed, failed });
}

export async function DELETE(req: NextRequest) {
  const live = isSupabaseConfigured();
  if (live && !(await isAdmin())) return Response.json({ error: "Only the Founders Doc team can remove an email." }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { slug?: unknown; id?: unknown } | null;
  const slug = typeof body?.slug === "string" && SLUG.test(body.slug) ? body.slug : "";
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : "";
  if (!slug || !id) return Response.json({ error: "Nothing to remove." }, { status: 400 });
  /* Only files under this client's own folder for this email are ever removed. */
  const mine = (list: EmailAttachment[] | null | undefined) => (list ?? []).map((a) => a.path ?? "").filter((p) => FILE_PATH.test(p) && p.startsWith(`${slug}/${id}/`));

  if (!live) {
    const list = demoEmails();
    const i = list.findIndex((x) => x.id === id && (x as CosecEmail & { slug?: string }).slug === slug);
    if (i < 0) return Response.json({ error: "That email is no longer there." }, { status: 404 });
    for (const p of mine(list[i].attachments)) demoFiles().delete(p);
    list.splice(i, 1);
    return Response.json({ ok: true });
  }

  const db = await createClient();
  const { data: row } = await db.from("cosec_emails").select("id, attachments, cosec_companies!inner(slug)").eq("id", id).eq("cosec_companies.slug", slug).maybeSingle();
  if (!row) return Response.json({ error: "That email is no longer there." }, { status: 404 });
  const { data: gone, error } = await db.from("cosec_emails").delete().eq("id", id).select("id");
  if (error || !gone?.length) return Response.json({ error: "Could not remove that email." }, { status: 400 });
  /* The row is gone, so nothing points at the files any more. If storage refuses, they are left behind unseen; say so. */
  const paths = mine((row as unknown as { attachments: EmailAttachment[] | null }).attachments);
  let filesLeft = 0;
  if (paths.length) {
    const { error: fileError } = await db.storage.from("cosec-files").remove(paths);
    if (fileError) {
      filesLeft = paths.length;
      console.error("[cosec/emails] files not removed", slug, id, fileError.message);
    }
  }
  return Response.json({ ok: true, filesLeft });
}
