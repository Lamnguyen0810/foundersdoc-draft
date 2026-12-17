import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { HANDOFF_PER_HOUR, codeOk, expired, handoffName } from "./handoff-core";

/**
 * 0409: the FD Sign Word add-in hands the PDF that Word made to FD Sign.
 * 1. The add-in asks for a one-time code (createHandoff) and uploads the PDF straight to a private
 *    bucket with a signed upload address (so the file never passes through our server's size limit).
 * 2. FD Sign opens at /fd-sign/new?handoff=<code>. The signed-in sender claims it (claimHandoff) and
 *    gets a 2-minute download address. Only the first claim, within 15 minutes, works.
 * 3. Once loaded, the file is deleted (finishHandoff). Anything left is deleted after an hour.
 * Only a hash of the code is stored.
 */
const BUCKET = "sign-handoffs";
const hash = (code: string) => createHash("sha256").update(code).digest("hex");
type Row = { code_hash: string; path: string; name: string; created_at: string; claimed_by: string | null; claimed_at: string | null };

export class HandoffError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/** delete what's over an hour old (rows and files); quietly, a few at a time */
async function sweep() {
  const db = supabaseAdmin();
  const old = await db.from("sign_handoffs").select("code_hash, path").lt("created_at", new Date(Date.now() - 3_600_000).toISOString()).limit(50);
  const rows = (old.data ?? []) as Array<{ code_hash: string; path: string }>;
  if (!rows.length) return;
  await db.storage.from(BUCKET).remove(rows.map((r) => r.path));
  await db.from("sign_handoffs").delete().in("code_hash", rows.map((r) => r.code_hash));
}

export async function createHandoff(rawName: unknown, ip: string | null): Promise<{ code: string; uploadUrl: string }> {
  const db = supabaseAdmin();
  void sweep().catch(() => {});
  if (ip) {
    const n = await db.from("sign_handoffs").select("code_hash", { count: "exact", head: true }).eq("ip", ip).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    if ((n.count ?? 0) >= HANDOFF_PER_HOUR) throw new HandoffError("Too many documents from here in the last hour. Please try again later.", 429);
  }
  const code = randomBytes(24).toString("base64url");
  const path = `${new Date().toISOString().slice(0, 10)}/${randomUUID()}.pdf`;
  const up = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (up.error || !up.data?.signedUrl) throw new HandoffError(/bucket/i.test(up.error?.message ?? "") ? "FD Sign's Word add-in is being set up (run supabase/169_fd_sign_word_handoff.sql)." : "Couldn't get ready for the upload. Please try again.", 503);
  const ins = await db.from("sign_handoffs").insert({ code_hash: hash(code), path, name: handoffName(rawName), ip });
  if (ins.error) throw new HandoffError(/sign_handoffs/i.test(ins.error.message) ? "FD Sign's Word add-in is being set up (run supabase/169_fd_sign_word_handoff.sql)." : "Couldn't get ready for the upload. Please try again.", 503);
  return { code, uploadUrl: up.data.signedUrl };
}

export async function claimHandoff(code: unknown, userId: string): Promise<{ name: string; url: string }> {
  if (!codeOk(code)) throw new HandoffError("This link from Word isn't valid. Please press Send for signing in Word again.");
  const db = supabaseAdmin();
  const r = await db.from("sign_handoffs").select("code_hash, path, name, created_at, claimed_by, claimed_at").eq("code_hash", hash(code)).maybeSingle();
  const row = r.data as Row | null;
  if (!row || expired(row.created_at)) throw new HandoffError("This link from Word has expired (links last 15 minutes). Please press Send for signing in Word again.", 410);
  if (row.claimed_by && row.claimed_by !== userId) throw new HandoffError("This link from Word has already been used. Please press Send for signing in Word again.", 410);
  if (!row.claimed_by) {
    /* only the first claim wins (the update matches only while unclaimed) */
    const u = await db.from("sign_handoffs").update({ claimed_by: userId, claimed_at: new Date().toISOString() }).eq("code_hash", row.code_hash).is("claimed_by", null).select("code_hash");
    if (!u.data?.length) throw new HandoffError("This link from Word has already been used. Please press Send for signing in Word again.", 410);
  }
  const s = await db.storage.from(BUCKET).createSignedUrl(row.path, 120);
  if (s.error || !s.data?.signedUrl) throw new HandoffError("The document from Word isn't there any more. Please press Send for signing in Word again.", 410);
  return { name: row.name, url: s.data.signedUrl };
}

export async function finishHandoff(code: unknown, userId: string): Promise<void> {
  if (!codeOk(code)) return;
  const db = supabaseAdmin();
  const r = await db.from("sign_handoffs").select("code_hash, path, claimed_by").eq("code_hash", hash(code)).maybeSingle();
  const row = r.data as Pick<Row, "code_hash" | "path" | "claimed_by"> | null;
  if (!row || row.claimed_by !== userId) return;
  await db.storage.from(BUCKET).remove([row.path]);
  await db.from("sign_handoffs").delete().eq("code_hash", row.code_hash);
}
