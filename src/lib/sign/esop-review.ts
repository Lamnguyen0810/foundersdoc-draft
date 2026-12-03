import "server-only";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { reviewLabel, isReviewer } from "./esop-review-label";

/**
 * 0332 (Rachel, 3 Dec 2026): Founders Doc approves a vesting's Option Certificates first
 * (administrator@foundersdoc.com), and only then do they go to the Director. To make that check
 * easy, the approval page shows, to that approver only, each holder's Letter of Grant and the
 * Option Certificates signed so far, straight from the ESOP dashboard (opened, never changed).
 */

export interface ReviewHolder {
  holderId: string;
  name: string;
  docs: Array<{ id: string; label: string }>;
}

export { isReviewer };

type Doc = { id: string; holder_id: string; kind: string; tranche: number | null; file_name: string; path: string | null; label?: string | null };

async function docsOf(holderIds: string[]): Promise<Doc[]> {
  const db = supabaseAdmin();
  const q = (cols: string) => db.from("esop_documents").select(cols).in("holder_id", holderIds).not("path", "is", null);
  let r = await q("id, holder_id, kind, tranche, file_name, path, label");
  if (r.error && /label/.test(r.error.message)) r = await q("id, holder_id, kind, tranche, file_name, path");
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as unknown as Doc[];
}

/** The holders' documents on the ESOP dashboard, Letters of Grant first, then certificates by tranche. */
export async function reviewDocs(holderIds: string[]): Promise<ReviewHolder[]> {
  const ids = [...new Set(holderIds.filter(Boolean))];
  if (!ids.length || !isSupabaseConfigured() || !isAdminClientConfigured()) return [];
  const db = supabaseAdmin();
  const hs = ((await db.from("esop_holders").select("id, name, legal_name").in("id", ids)).data ?? []) as Array<{ id: string; name: string; legal_name: string | null }>;
  const docs = await docsOf(ids);
  return ids
    .map((id) => {
      const h = hs.find((x) => x.id === id);
      const mine = docs
        .filter((d) => d.holder_id === id)
        .map((d) => ({ d, l: reviewLabel(d.kind, d.tranche, d.file_name, d.label ?? null) }))
        .sort((a, b) => a.l.order - b.l.order || a.l.text.localeCompare(b.l.text));
      return { holderId: id, name: h?.legal_name?.trim() || h?.name || "Holder", docs: mine.map(({ d, l }) => ({ id: d.id, label: l.text })) };
    })
    .filter((h) => h.docs.length);
}

/** One of those documents, only if it belongs to one of these holders. */
export async function reviewFile(docId: string, holderIds: string[]): Promise<{ bytes: Uint8Array; fileName: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(docId) || !holderIds.length || !isSupabaseConfigured() || !isAdminClientConfigured()) return null;
  const d = (await docsOf(holderIds)).find((x) => x.id === docId);
  if (!d?.path) return null;
  const f = await supabaseAdmin().storage.from("esop-docs").download(d.path);
  if (f.error || !f.data) return null;
  return { bytes: new Uint8Array(await f.data.arrayBuffer()), fileName: d.file_name };
}
