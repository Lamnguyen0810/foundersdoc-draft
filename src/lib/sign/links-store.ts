import "server-only";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import type { FirstMode, LinkField, SignLink } from "./links";

/**
 * 0348 · 0349: FD Sign links (SQL 153 · 154, public.sign_links), read and written on the server only.
 * Without Supabase (local preview) they live in memory, like the rest of FD Sign there.
 * Until SQL 154 is run, links still read as before (Founders Doc's, signed once) and new ones
 * can't be saved, so nothing breaks in between.
 */
export const linkCreator = (slug: string) => `FD Sign link: ${slug}`;

export interface LinkStats {
  started: number;
  signed: number;
  last: string | null;
}

export type LinkSave = Omit<SignLink, "updatedAt" | "updatedBy">;

export interface LinkStore {
  kind: "memory" | "supabase";
  /** SQL 153 run (the table is there) */
  ready(): Promise<boolean>;
  /** SQL 154 run (links for everyone) */
  ready154(): Promise<boolean>;
  /** an account's own links; with fd = true also the Founders Doc ones (no owner) */
  list(ownerId: string | null, fd: boolean): Promise<SignLink[]>;
  get(slug: string): Promise<SignLink | null>;
  pdf(slug: string): Promise<Uint8Array | null>;
  /** the sender's drawn signature ("once"), or null */
  signature(slug: string): Promise<Uint8Array | null>;
  /** create or replace a link; bytes = null keeps its document; png: undefined keeps it, null removes it */
  save(
    link: LinkSave,
    bytes: Uint8Array | null,
    png: Uint8Array | null | undefined,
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
  owner_id?: string | null;
  owner_email?: string | null;
  owner_name?: string | null;
  from_fd?: boolean | null;
  first_mode?: string | null;
  drawn?: boolean | null;
};
const COLS_153 =
  "slug, title, heading, intro, role, ask_company, file_name, page_count, fields, fd_name, fd_title, cc, slack_channel, active, updated_at, updated_by";
const COLS = `${COLS_153}, owner_id, owner_email, owner_name, from_fd, first_mode`;

const fromRow = (r: Row): SignLink => {
  const mode: FirstMode =
    r.first_mode === "none" ||
    r.first_mode === "already" ||
    r.first_mode === "once"
      ? r.first_mode
      : r.fd_name
        ? "once"
        : "none";
  return {
    slug: r.slug,
    title: r.title,
    heading: r.heading,
    intro: r.intro,
    role: r.role,
    askCompany: r.ask_company,
    fields: Array.isArray(r.fields) ? r.fields : [],
    first: { mode, name: r.fd_name, title: r.fd_title, drawn: !!r.drawn },
    owner: r.owner_id
      ? {
          id: r.owner_id,
          email: r.owner_email ?? "",
          name: r.owner_name ?? r.owner_email ?? "",
        }
      : null,
    fromFd: r.owner_id ? r.from_fd === true : true,
    cc: r.cc ?? [],
    slackChannel: r.slack_channel,
    active: r.active,
    fileName: r.file_name,
    pageCount: r.page_count,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
  };
};
const toRow = (l: LinkSave) => ({
  slug: l.slug,
  title: l.title,
  heading: l.heading,
  intro: l.intro,
  role: l.role,
  ask_company: l.askCompany,
  file_name: l.fileName,
  page_count: l.pageCount,
  fields: l.fields,
  fd_name: l.first.mode === "none" ? null : l.first.name,
  fd_title: l.first.mode === "none" ? null : l.first.title,
  cc: l.cc,
  slack_channel: l.slackChannel,
  active: l.active,
  owner_id: l.owner?.id ?? null,
  owner_email: l.owner?.email ?? null,
  owner_name: l.owner?.name ?? null,
  from_fd: l.fromFd,
  first_mode: l.first.mode,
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
  let has154: boolean | null = null;
  const v154 = async () => {
    if (has154 === null)
      has154 = !(
        await db
          .from("sign_links")
          .select("owner_id, first_mode, signer_png")
          .limit(1)
      ).error;
    return has154;
  };
  const cols = async () => ((await v154()) ? COLS : COLS_153);
  return {
    kind: "supabase",
    async ready() {
      return !(await db.from("sign_links").select("slug").limit(1)).error;
    },
    ready154: v154,
    async list(ownerId, fd) {
      const new154 = await v154();
      let q = db.from("sign_links").select(await cols());
      if (new154) {
        if (ownerId && fd) q = q.or(`owner_id.eq.${ownerId},owner_id.is.null`);
        else if (ownerId) q = q.eq("owner_id", ownerId);
        else if (fd) q = q.is("owner_id", null);
        else return [];
      } else if (!fd) return [];
      const r = await q.order("updated_at", { ascending: false }).limit(200);
      if (r.error) throw new Error(r.error.message);
      return ((r.data ?? []) as unknown as Row[]).map(fromRow);
    },
    async get(slug) {
      const r = await db
        .from("sign_links")
        .select(await cols())
        .eq("slug", slug)
        .maybeSingle();
      if (r.error) throw new Error(r.error.message);
      return r.data ? fromRow(r.data as unknown as Row) : null;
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
    async signature(slug) {
      if (!(await v154())) return null;
      const r = await db
        .from("sign_links")
        .select("signer_png")
        .eq("slug", slug)
        .maybeSingle();
      if (r.error) throw new Error(r.error.message);
      return fromHex((r.data as { signer_png?: unknown } | null)?.signer_png);
    },
    async save(link, bytes, png, by) {
      if (!(await v154())) throw new Error("run 154");
      const now = new Date().toISOString();
      const row = {
        ...toRow(link),
        updated_by: by,
        updated_at: now,
        ...(bytes ? { original: toHex(bytes) } : {}),
        ...(png !== undefined ? { signer_png: png ? toHex(png) : null } : {}),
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

type Mem = Map<
  string,
  { link: SignLink; bytes: Uint8Array; png: Uint8Array | null }
>;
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
    async ready154() {
      return true;
    },
    async list(ownerId, fd) {
      return [...m.values()]
        .map((x) => x.link)
        .filter((l) => (l.owner ? l.owner.id === ownerId : fd))
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    },
    async get(slug) {
      const x = m.get(slug);
      return x
        ? { ...x.link, first: { ...x.link.first, drawn: !!x.png } }
        : null;
    },
    async pdf(slug) {
      return m.get(slug)?.bytes ?? null;
    },
    async signature(slug) {
      return m.get(slug)?.png ?? null;
    },
    async save(link, bytes, png, by) {
      const had = m.get(link.slug);
      const b = bytes ?? had?.bytes;
      if (!b) throw new Error("no document");
      m.set(link.slug, {
        link: { ...link, updatedAt: new Date().toISOString(), updatedBy: by },
        bytes: b,
        png: png === undefined ? (had?.png ?? null) : png,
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
