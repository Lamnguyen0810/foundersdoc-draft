import "server-only";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import type { LinkField, SignLink } from "./links";

/**
 * 0348: FD Sign links (SQL 153, public.sign_links), read and written on the server only.
 * Without Supabase (local preview) they live in memory, like the rest of FD Sign there.
 */
export const linkCreator = (slug: string) => `FD Sign link: ${slug}`;

export interface LinkStats {
  started: number;
  signed: number;
  last: string | null;
}

export interface LinkStore {
  kind: "memory" | "supabase";
  ready(): Promise<boolean>;
  list(): Promise<SignLink[]>;
  get(slug: string): Promise<SignLink | null>;
  pdf(slug: string): Promise<Uint8Array | null>;
  /** create or replace a link; bytes = null keeps the document it has */
  save(
    link: Omit<SignLink, "updatedAt" | "updatedBy">,
    bytes: Uint8Array | null,
    by: string,
  ): Promise<void>;
  setActive(slug: string, active: boolean, by: string): Promise<boolean>;
  stats(slugs: string[]): Promise<Map<string, LinkStats>>;
}

type Row = {
  slug: string;
  title: string;
  heading: string;
  intro: string | null;
  role: string;
  ask_company: boolean;
  file_name: string;
  page_count: number | null;
  fields: LinkField[] | null;
  fd_name: string | null;
  fd_title: string | null;
  cc: string[] | null;
  slack_channel: string | null;
  active: boolean;
  updated_at: string | null;
  updated_by: string | null;
};
const COLS =
  "slug, title, heading, intro, role, ask_company, file_name, page_count, fields, fd_name, fd_title, cc, slack_channel, active, updated_at, updated_by";

const fromRow = (r: Row): SignLink => ({
  slug: r.slug,
  title: r.title,
  heading: r.heading,
  intro: r.intro,
  role: r.role,
  askCompany: r.ask_company,
  fields: Array.isArray(r.fields) ? r.fields : [],
  fd: r.fd_name ? { name: r.fd_name, title: r.fd_title } : null,
  cc: r.cc ?? [],
  slackChannel: r.slack_channel,
  active: r.active,
  fileName: r.file_name,
  pageCount: r.page_count,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});
const toRow = (l: Omit<SignLink, "updatedAt" | "updatedBy">) => ({
  slug: l.slug,
  title: l.title,
  heading: l.heading,
  intro: l.intro,
  role: l.role,
  ask_company: l.askCompany,
  file_name: l.fileName,
  page_count: l.pageCount,
  fields: l.fields,
  fd_name: l.fd?.name ?? null,
  fd_title: l.fd?.title ?? null,
  cc: l.cc,
  slack_channel: l.slackChannel,
  active: l.active,
});

const toHex = (b: Uint8Array) => "\\x" + Buffer.from(b).toString("hex");
function fromHex(v: unknown): Uint8Array | null {
  if (typeof v !== "string" || !v) return null;
  if (v.startsWith("\\x"))
    return new Uint8Array(Buffer.from(v.slice(2), "hex"));
  return new Uint8Array(Buffer.from(v, "base64"));
}

function count(
  rows: Array<{
    created_by: string | null;
    status: string;
    created_at: string;
  }>,
  slugs: string[],
) {
  const out = new Map<string, LinkStats>(
    slugs.map((s) => [s, { started: 0, signed: 0, last: null }]),
  );
  const bySlug = new Map(slugs.map((s) => [linkCreator(s), s]));
  for (const r of rows) {
    const s = r.created_by ? bySlug.get(r.created_by) : undefined;
    const st = s ? out.get(s) : undefined;
    if (!st) continue;
    st.started++;
    if (r.status === "completed") st.signed++;
    if (!st.last || r.created_at > st.last) st.last = r.created_at;
  }
  return out;
}

function supabaseLinks(): LinkStore {
  const db = supabaseAdmin();
  return {
    kind: "supabase",
    async ready() {
      const r = await db.from("sign_links").select("slug").limit(1);
      return !r.error;
    },
    async list() {
      const r = await db
        .from("sign_links")
        .select(COLS)
        .order("updated_at", { ascending: false })
        .limit(200);
      if (r.error) throw new Error(r.error.message);
      return ((r.data ?? []) as Row[]).map(fromRow);
    },
    async get(slug) {
      const r = await db
        .from("sign_links")
        .select(COLS)
        .eq("slug", slug)
        .maybeSingle();
      if (r.error) throw new Error(r.error.message);
      return r.data ? fromRow(r.data as Row) : null;
    },
    async pdf(slug) {
      const r = await db
        .from("sign_links")
        .select("original")
        .eq("slug", slug)
        .maybeSingle();
      if (r.error) throw new Error(r.error.message);
      return fromHex((r.data as { original?: unknown } | null)?.original);
    },
    async save(link, bytes, by) {
      const now = new Date().toISOString();
      const row = {
        ...toRow(link),
        updated_by: by,
        updated_at: now,
        ...(bytes ? { original: toHex(bytes) } : {}),
      };
      const had = await db
        .from("sign_links")
        .select("slug")
        .eq("slug", link.slug)
        .maybeSingle();
      if (had.error) throw new Error(had.error.message);
      if (had.data) {
        const u = await db.from("sign_links").update(row).eq("slug", link.slug);
        if (u.error) throw new Error(u.error.message);
      } else {
        if (!bytes) throw new Error("no document");
        const i = await db
          .from("sign_links")
          .insert({ ...row, created_by: by, created_at: now });
        if (i.error) throw new Error(i.error.message);
      }
    },
    async setActive(slug, active, by) {
      const r = await db
        .from("sign_links")
        .update({
          active,
          updated_by: by,
          updated_at: new Date().toISOString(),
        })
        .eq("slug", slug)
        .select("slug");
      if (r.error) throw new Error(r.error.message);
      return (r.data ?? []).length > 0;
    },
    async stats(slugs) {
      if (!slugs.length) return new Map();
      const r = await db
        .from("sign_envelopes")
        .select("created_by, status, created_at")
        .in("created_by", slugs.map(linkCreator))
        .order("created_at", { ascending: false })
        .limit(5000);
      if (r.error) throw new Error(r.error.message);
      return count(
        (r.data ?? []) as Array<{
          created_by: string | null;
          status: string;
          created_at: string;
        }>,
        slugs,
      );
    },
  };
}

type Mem = Map<string, { link: SignLink; bytes: Uint8Array }>;
const g = globalThis as unknown as {
  __fdsignLinks?: Mem;
  __fdsign?: {
    env?: Map<
      string,
      { created_by: string | null; status: string; created_at: string }
    >;
  };
};

function memoryLinks(): LinkStore {
  const m: Mem = (g.__fdsignLinks ??= new Map());
  return {
    kind: "memory",
    async ready() {
      return true;
    },
    async list() {
      return [...m.values()]
        .map((x) => x.link)
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    },
    async get(slug) {
      return m.get(slug)?.link ?? null;
    },
    async pdf(slug) {
      return m.get(slug)?.bytes ?? null;
    },
    async save(link, bytes, by) {
      const had = m.get(link.slug);
      const b = bytes ?? had?.bytes;
      if (!b) throw new Error("no document");
      m.set(link.slug, {
        link: { ...link, updatedAt: new Date().toISOString(), updatedBy: by },
        bytes: b,
      });
    },
    async setActive(slug, active, by) {
      const had = m.get(slug);
      if (!had) return false;
      m.set(slug, {
        ...had,
        link: {
          ...had.link,
          active,
          updatedAt: new Date().toISOString(),
          updatedBy: by,
        },
      });
      return true;
    },
    async stats(slugs) {
      return count([...(g.__fdsign?.env?.values() ?? [])], slugs);
    },
  };
}

export function linkStore(): LinkStore | null {
  if (!isSupabaseConfigured()) return memoryLinks();
  if (!isAdminClientConfigured()) return null;
  return supabaseLinks();
}
