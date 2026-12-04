"use client";

import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CompanyDocKind, EsopDocument, EsopHolder } from "@/lib/esop/vesting";
import { fmtDay } from "@/lib/esop/vesting";
import {
  SORTS,
  canDelete,
  canMoveFolder,
  childFolders,
  cleanFileName,
  cleanFolderName,
  countIn,
  folderOf,
  pathTo,
  sectionOf,
  sortDocs,
  within,
  type DocSection,
  type FileDelete,
  type Folder,
  type SortKey,
} from "@/lib/esop/doc-tree";
import { Ic } from "./icons";
import { fileSize } from "./model";

/**
 * 0338 (Lam, 4 Dec 2026): the document tabs (ESOP rules, Resolutions, Letters of Grant,
 * Option certificates, All documents) as a file explorer: folders in folders, sort,
 * list or tiles, a details panel, move (also by dragging), rename, and delete to
 * "Recently deleted" (restore any time). Who may delete is a Setting (SQL 151).
 * Before 151 is run the page works as before: the list, search, open and download.
 */

const TITLE: Record<DocSection, string> = {
  esop_rules: "ESOP rules",
  resolution: "Resolutions",
  letter_of_grant: "Letters of Grant",
  certificate: "Option certificates",
  all: "All documents",
};
const KIND_TEXT: Record<string, string> = { letter_of_grant: "Letter of Grant", certificate: "Option certificate", esop_rules: "ESOP rules", resolution: "Resolution", other: "Document" };
const typeText = (d: EsopDocument) =>
  `${KIND_TEXT[d.kind] ?? "Document"}${d.kind === "certificate" && d.tranche ? ` · T${d.tranche}` : ""}${d.label && d.label !== "Original" ? ` · ${d.label}` : ""}`;
const when = (iso: string) => {
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? "" : `${fmtDay(iso.slice(0, 10))}, ${t.toLocaleTimeString("en-SG", { hour: "numeric", minute: "2-digit" })}`;
};

interface Deleted {
  id: string;
  kind: string;
  file_name: string;
  holder_id: string | null;
  path: string | null;
  deleted_at: string;
  deleted_by: string | null;
}

type Dialog =
  | { k: "newFolder" }
  | { k: "renameFolder"; id: string }
  | { k: "renameFile"; id: string }
  | { k: "move"; ids: string[]; folder?: string }
  | { k: "delete"; ids: string[] }
  | { k: "deleteFolder"; id: string }
  | null;

export default function DocsExplorer(p: {
  section: DocSection;
  docs: EsopDocument[];
  setDocs: (f: (l: EsopDocument[]) => EsopDocument[]) => void;
  holders: EsopHolder[];
  /** null = SQL 151 not run yet: no folders, no delete */
  folders: Folder[] | null;
  setFolders: (f: (l: Folder[] | null) => Folder[] | null) => void;
  client: SupabaseClient | null;
  companyId: string;
  viewer: string;
  canEdit: boolean;
  canManage: boolean;
  fdAdmin: boolean;
  fileDelete: FileDelete | null;
  busy: boolean;
  q: string;
  setQ: (v: string) => void;
  onOpen: (d: EsopDocument) => void;
  onZip: (list: EsopDocument[], name: string) => void;
  onUpload: (kind: CompanyDocKind, folder: string | null) => void;
  onHolder: (id: string) => void;
  say: (t: string) => false;
}) {
  const { client } = p;
  const ready = p.folders !== null;
  const folders = useMemo(() => p.folders ?? [], [p.folders]);
  const setFolders = (f: (l: Folder[]) => Folder[]) => p.setFolders((l) => f(l ?? []));
  /* in All documents: which tab's files we are in (null = its own top level) */
  const [sub, setSub] = useState<DocSection | null>(null);
  const [at, setAt] = useState<string | null>(null);
  /* the sort and view this person last chose (this browser only). The tabs open after the page has
     loaded (the dashboard starts on ESOP), so reading the browser here never differs from the server */
  const [sort, setSort] = useState<SortKey>(() => {
    const so = read("esop-doc-sort");
    return SORTS.some(([k]) => k === so) ? (so as SortKey) : "name";
  });
  const [view, setView] = useState<"list" | "grid">(() => (read("esop-doc-view") === "grid" ? "grid" : "list"));
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; folder: boolean; x: number; y: number } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [name, setName] = useState("");
  const [trash, setTrash] = useState<Deleted[] | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [drop, setDrop] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [dragging, setDragging] = useState<{ ids: string[]; folder?: string } | null>(null);

  const ctx: DocSection = p.section === "all" ? (sub ?? "all") : p.section;
  const byId = useMemo(() => new Map(p.holders.map((h) => [h.id, h])), [p.holders]);
  const holderName = (id: string | null) => (id ? (byId.get(id)?.legal_name?.trim() || byId.get(id)?.name) ?? "" : "");
  const organise = ready && p.canEdit;
  const may = (d: EsopDocument) => ready && canDelete({ fdAdmin: p.fdAdmin, canManage: p.canManage, canEdit: p.canEdit, setting: p.fileDelete }, d);
  const companyKind: CompanyDocKind | null = ctx === "esop_rules" ? "esop_rules" : ctx === "resolution" ? "resolution" : ctx === "all" ? "other" : null;

  useEffect(() => {
    write("esop-doc-sort", sort);
    write("esop-doc-view", view);
  }, [sort, view]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(null);
      setDialog(null);
      setDetail(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const inCtx = p.docs.filter((d) => sectionOf(d.kind) === ctx);
  const s = p.q.trim().toLowerCase();
  const searching = !!s;
  /* searching looks through the whole tab (every folder); otherwise the folder on screen */
  const tabDocs = p.section === "all" && !sub ? p.docs : inCtx;
  const shown = sortDocs(
    searching
      ? tabDocs.filter((d) => [d.file_name, holderName(d.holder_id), byId.get(d.holder_id ?? "")?.name ?? "", typeText(d), d.holder_id ? `batch ${byId.get(d.holder_id)?.batch ?? ""}` : "company"].join(" ").toLowerCase().includes(s))
      : inCtx.filter((d) => folderOf(d, folders) === at),
    sort,
    holderName,
  );
  const subFolders = searching || !ready ? [] : childFolders(folders, ctx, at);
  const crumbs = pathTo(folders, at);
  const here = crumbs.length ? crumbs[crumbs.length - 1].name : p.section === "all" && sub ? TITLE[sub] : TITLE[p.section];
  const total = p.section === "all" ? p.docs.length : inCtx.length;
  const allSel = shown.length > 0 && shown.every((d) => sel.has(d.id));
  /* "Download all": everything here, inside folders too (the whole tab at its top level) */
  const allHere = searching
    ? shown
    : p.section === "all" && !sub
      ? p.docs
      : at
        ? inCtx.filter((d) => {
            const f = folderOf(d, folders);
            return f != null && within(folders, at).has(f);
          })
        : inCtx;
  const picked = p.docs.filter((d) => sel.has(d.id));
  const shownDetail = p.docs.find((d) => d.id === detail) ?? null;

  function go(section: DocSection | null, folder: string | null) {
    if (p.section === "all") setSub(section);
    setAt(folder);
    setSel(new Set());
    setShowTrash(false);
    p.setQ("");
  }

  /* ── changes (saved with the person's own login; SQL 151 checks each one) ── */
  async function run<T>(label: string, f: () => Promise<T>): Promise<T | null> {
    setWorking(true);
    try {
      return await f();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      p.say(/not allowed/.test(m) ? "You don't have permission to do that here." : /another tab/.test(m) ? "A file can only go into a folder in its own tab." : /does not exist|esop_folders|folder_id|esop_trash/.test(m) ? "This needs supabase/151_esop_file_organiser.sql first." : `${label}: ${m}`);
      return null;
    } finally {
      setWorking(false);
    }
  }
  const must = <T,>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };

  async function newFolder(n: string) {
    const nm = cleanFolderName(n);
    if (!nm) return p.say("Give the folder a name.");
    if (childFolders(folders, ctx, at).some((f) => f.name.toLowerCase() === nm.toLowerCase())) return p.say(`There is already a folder called “${nm}” here.`);
    const row = { company_id: p.companyId, section: ctx, parent_id: at, name: nm, created_by: p.viewer };
    const made = client ? await run("Folder not made", async () => must(await client.from("esop_folders").insert(row).select("*").single<Folder>())) : { ...row, id: crypto.randomUUID() };
    if (!made) return;
    setFolders((l) => [...l, made]);
    setDialog(null);
    p.say(`Folder “${nm}” made`);
  }
  async function renameFolder(id: string, n: string) {
    const nm = cleanFolderName(n);
    if (!nm) return p.say("Give the folder a name.");
    const ok = client ? await run("Not renamed", async () => must(await client.from("esop_folders").update({ name: nm }).eq("id", id).select("id"))) : true;
    if (!ok) return;
    setFolders((l) => l.map((f) => (f.id === id ? { ...f, name: nm } : f)));
    setDialog(null);
  }
  async function deleteFolder(id: string) {
    const f = folders.find((x) => x.id === id);
    if (!f) return;
    const up = f.parent_id ?? null;
    const ok = client
      ? await run("Folder not deleted", async () => {
          must(await client.from("esop_documents").update({ folder_id: up }).eq("folder_id", id).select("id"));
          must(await client.from("esop_folders").update({ parent_id: up }).eq("parent_id", id).select("id"));
          must(await client.from("esop_folders").delete().eq("id", id).select("id"));
          return true;
        })
      : true;
    if (!ok) return;
    p.setDocs((l) => l.map((d) => (d.folder_id === id ? { ...d, folder_id: up } : d)));
    setFolders((l) => l.filter((x) => x.id !== id).map((x) => (x.parent_id === id ? { ...x, parent_id: up } : x)));
    if (at === id) setAt(up);
    setDialog(null);
    p.say(`Folder “${f.name}” deleted · its files are now in ${up ? (folders.find((x) => x.id === up)?.name ?? "the folder above") : here}`);
  }
  async function moveFiles(ids: string[], to: string | null) {
    const list = p.docs.filter((d) => ids.includes(d.id));
    const t = to ? folders.find((f) => f.id === to) : null;
    const fit = list.filter((d) => !t || sectionOf(d.kind) === t.section);
    if (!fit.length) return p.say("A file can only go into a folder in its own tab.");
    const before = new Map(fit.map((d) => [d.id, d.folder_id ?? null]));
    const ok = client ? await run("Not moved", async () => must(await client.from("esop_documents").update({ folder_id: to }).in("id", fit.map((d) => d.id)).select("id"))) : true;
    if (!ok) return;
    p.setDocs((l) => l.map((d) => (before.has(d.id) ? { ...d, folder_id: to } : d)));
    setSel(new Set());
    setDialog(null);
    p.say(`${fit.length} file${fit.length === 1 ? "" : "s"} moved to ${t ? t.name : TITLE[sectionOf(fit[0].kind)]}${fit.length < list.length ? ` · ${list.length - fit.length} from another tab stayed where they were` : ""}`);
  }
  async function moveFolder(id: string, to: string | null) {
    if (!canMoveFolder(folders, id, to)) return p.say("A folder can't go inside itself.");
    const ok = client ? await run("Not moved", async () => must(await client.from("esop_folders").update({ parent_id: to }).eq("id", id).select("id"))) : true;
    if (!ok) return;
    setFolders((l) => l.map((f) => (f.id === id ? { ...f, parent_id: to } : f)));
    setDialog(null);
  }
  async function renameFile(id: string, n: string) {
    const d = p.docs.find((x) => x.id === id);
    if (!d) return;
    const nm = cleanFileName(n, d.file_name);
    const ok = client ? await run("Not renamed", async () => must(await client.from("esop_documents").update({ file_name: nm }).eq("id", id).select("id"))) : true;
    if (!ok) return;
    p.setDocs((l) => l.map((x) => (x.id === id ? { ...x, file_name: nm } : x)));
    setDialog(null);
  }
  async function trashFiles(ids: string[]) {
    const list = p.docs.filter((d) => ids.includes(d.id));
    const allowed = list.filter(may);
    if (!allowed.length) return p.say("You don't have permission to delete these files.");
    const n = client ? await run("Not deleted", async () => must(await client.rpc("esop_trash_files", { p_ids: allowed.map((d) => d.id) })) as number) : allowed.length;
    if (n == null) return;
    const gone = new Set(allowed.map((d) => d.id));
    p.setDocs((l) => l.filter((d) => !gone.has(d.id)));
    setTrash(null);
    setSel(new Set());
    setDialog(null);
    if (detail && gone.has(detail)) setDetail(null);
    p.say(`${allowed.length} file${allowed.length === 1 ? "" : "s"} moved to Recently deleted${allowed.length < list.length ? ` · ${list.length - allowed.length} kept (only Founders Doc can delete those)` : ""}`);
  }
  async function loadTrash() {
    if (!client) return setTrash([]);
    const r = await run("Could not load", async () => must(await client.from("esop_documents_deleted").select("id, kind, file_name, holder_id, path, deleted_at, deleted_by").eq("company_id", p.companyId).order("deleted_at", { ascending: false }).limit(300)));
    setTrash((r as Deleted[] | null) ?? []);
  }
  async function restore(ids: string[]) {
    if (!client) return;
    const n = await run("Not restored", async () => must(await client.rpc("esop_restore_files", { p_ids: ids })) as number);
    if (n == null) return;
    const back = await run("Restored, but not reloaded", async () => must(await client.from("esop_documents").select("*").in("id", ids)));
    if (back) p.setDocs((l) => [...l.filter((d) => !ids.includes(d.id)), ...(back as EsopDocument[])]);
    setTrash((t) => (t ?? []).filter((x) => !ids.includes(x.id)));
    p.say(`${ids.length} file${ids.length === 1 ? "" : "s"} restored`);
  }
  async function forever(ids: string[]) {
    if (!client || !p.fdAdmin) return;
    const list = (trash ?? []).filter((x) => ids.includes(x.id));
    if (!window.confirm(`Delete ${list.length} file${list.length === 1 ? "" : "s"} forever? This can't be undone.`)) return;
    const ok = await run("Not deleted", async () => {
      const paths = list.map((x) => x.path).filter((x): x is string => !!x);
      if (paths.length) {
        const r = await client.storage.from("esop-docs").remove(paths);
        if (r.error) throw new Error(r.error.message);
      }
      must(await client.from("esop_documents_deleted").delete().in("id", ids).select("id"));
      return true;
    });
    if (!ok) return;
    setTrash((t) => (t ?? []).filter((x) => !ids.includes(x.id)));
    p.say(`${list.length} file${list.length === 1 ? "" : "s"} deleted forever`);
  }

  /* ── drag a file (or the ticked files) onto a folder or a step of the path ── */
  const dragProps = (id: string, folder = false) =>
    organise
      ? {
          draggable: true,
          onDragStart: (e: React.DragEvent) => {
            setDragging(folder ? { ids: [], folder: id } : { ids: sel.has(id) ? [...sel] : [id] });
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", id);
          },
          onDragEnd: () => {
            setDragging(null);
            setDrop(null);
          },
        }
      : {};
  const dropProps = (key: string, to: string | null) =>
    organise
      ? {
          onDragOver: (e: React.DragEvent) => {
            if (!dragging) return;
            e.preventDefault();
            setDrop(key);
          },
          onDragLeave: () => setDrop((d) => (d === key ? null : d)),
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            const d = dragging;
            setDragging(null);
            setDrop(null);
            if (!d) return;
            if (d.folder) {
              if (d.folder !== to) void moveFolder(d.folder, to);
            } else void moveFiles(d.ids, to);
          },
        }
      : {};

  const openMenu = (e: React.MouseEvent, id: string, folder: boolean) => {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenu({ id, folder, x: Math.max(8, Math.min(window.innerWidth - 220, r.right - 210)), y: r.bottom + 4 });
  };
  const toggle = (id: string) =>
    setSel((s0) => {
      const n = new Set(s0);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  /* ── what's on screen ── */
  const sectionTiles = p.section === "all" && !sub && !searching && !showTrash ? (["esop_rules", "resolution", "letter_of_grant", "certificate"] as DocSection[]) : [];

  return (
    <>
      <header className="ev-title">
        <h1>{TITLE[p.section]}</h1>
        <span>
          {total} {total === 1 ? "document" : "documents"}
          {ready ? ` · ${folders.filter((f) => p.section === "all" || f.section === p.section).length} folders` : ""}
          {p.section === "letter_of_grant" || p.section === "certificate" ? " · upload them on each holder, under ESOP" : ""}
        </span>
      </header>

      <div className="ev-oh">
        <label className="ev-search wide">
          <Ic n="search" w={2} />
          <span className="ev-sr">Search documents</span>
          <input type="search" placeholder="Search file, holder, batch or T2" value={p.q} onChange={(e) => p.setQ(e.target.value)} />
        </label>
        <div className="ev-ohb">
          <label className="ev-fx-sort">
            <span className="ev-sr">Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              {SORTS.map(([k, t]) => (
                <option key={k} value={k}>
                  Sort: {t}
                </option>
              ))}
            </select>
          </label>
          <div className="ev-fx-view" role="group" aria-label="View">
            <button className={view === "list" ? "on" : ""} aria-pressed={view === "list"} onClick={() => setView("list")} title="List">
              <Ic n="list" w={2} />
            </button>
            <button className={view === "grid" ? "on" : ""} aria-pressed={view === "grid"} onClick={() => setView("grid")} title="Tiles">
              <Ic n="grid" />
            </button>
          </div>
          {organise && !showTrash && (
            <button
              className="ev-btn"
              onClick={() => {
                setName("New folder");
                setDialog({ k: "newFolder" });
              }}
            >
              <Ic n="newfolder" />
              New folder
            </button>
          )}
          <button className="ev-btn" disabled={p.busy || !(picked.length || allHere.length)} onClick={() => p.onZip(picked.length ? picked : allHere, here)}>
            <Ic n="download" />
            {picked.length ? `Download ${picked.length}` : "Download all"}
          </button>
          {companyKind && p.canEdit && !showTrash && (
            <button className="ev-btn gold" onClick={() => p.onUpload(companyKind, ready ? at : null)}>
              <Ic n="upload" />
              Upload{at ? " here" : ""}
            </button>
          )}
        </div>
      </div>

      <section className="ev-reg ev-fx">
        <nav className="ev-fx-path" aria-label="Folder path">
          {showTrash ? (
            <>
              <button onClick={() => setShowTrash(false)}>{TITLE[p.section]}</button>
              <i>›</i>
              <b>Recently deleted</b>
            </>
          ) : searching ? (
            <b>
              Results for “{p.q.trim()}” <span className="ev-muted">in {p.section === "all" && sub ? TITLE[sub] : TITLE[p.section]}</span>
            </b>
          ) : (
            <>
              {(at || sub) && (
                <button className={`up ${drop === "path-top" ? "drop" : ""}`} onClick={() => go(crumbs.length > 1 ? sub : null, crumbs.length > 1 ? crumbs[crumbs.length - 2].id : null)} aria-label="Up one folder" {...(at ? dropProps("path-top", crumbs.length > 1 ? crumbs[crumbs.length - 2].id : null) : {})}>
                  <Ic n="back" w={2} />
                </button>
              )}
              {at || sub ? (
                <button className={drop === "path-root" ? "drop" : ""} onClick={() => go(null, null)} {...(p.section !== "all" ? dropProps("path-root", null) : {})}>
                  {TITLE[p.section]}
                </button>
              ) : (
                <b>{TITLE[p.section]}</b>
              )}
              {p.section === "all" && sub && (
                <>
                  <i>›</i>
                  {at ? (
                    <button className={drop === "path-sub" ? "drop" : ""} onClick={() => go(sub, null)} {...dropProps("path-sub", null)}>
                      {TITLE[sub]}
                    </button>
                  ) : (
                    <b>{TITLE[sub]}</b>
                  )}
                </>
              )}
              {crumbs.map((f, i) => (
                <span key={f.id} className="ev-fx-crumb">
                  <i>›</i>
                  {i === crumbs.length - 1 ? (
                    <b>{f.name}</b>
                  ) : (
                    <button className={drop === `path-${f.id}` ? "drop" : ""} onClick={() => go(sub, f.id)} {...dropProps(`path-${f.id}`, f.id)}>
                      {f.name}
                    </button>
                  )}
                </span>
              ))}
            </>
          )}
        </nav>

        {!ready && p.canEdit && p.fdAdmin && <div className="ev-fx-note">Folders, moving and Recently deleted need supabase/151_esop_file_organiser.sql to be run first.</div>}

        {showTrash ? (
          <TrashList
            items={trash}
            holderName={holderName}
            canRestore={p.canEdit}
            fdAdmin={p.fdAdmin}
            onRestore={(ids) => void restore(ids)}
            onForever={(ids) => void forever(ids)}
          />
        ) : (
          <>
            {(sectionTiles.length > 0 || subFolders.length > 0) && (
              <div className="ev-fx-tiles">
                {sectionTiles.map((sct) => {
                  const n = p.docs.filter((d) => sectionOf(d.kind) === sct).length;
                  return (
                    <button key={sct} className="ev-fx-folder auto" onClick={() => go(sct, null)}>
                      <FolderIcon auto />
                      <span>
                        <b>{TITLE[sct]}</b>
                        <small>
                          {n} file{n === 1 ? "" : "s"}
                          {ready ? ` · ${folders.filter((f) => f.section === sct && !f.parent_id).length} folders` : ""}
                        </small>
                      </span>
                    </button>
                  );
                })}
                {subFolders.map((f) => {
                  const n = countIn(p.docs, folders, f.id);
                  const kids = childFolders(folders, ctx, f.id).length;
                  return (
                    <div key={f.id} className={`ev-fx-folder ${drop === f.id ? "drop" : ""}`} {...dropProps(f.id, f.id)} {...dragProps(f.id, true)}>
                      <button className="open" onClick={() => go(sub, f.id)}>
                        <FolderIcon />
                        <span>
                          <b>{f.name}</b>
                          <small>
                            {kids ? `${kids} folder${kids === 1 ? "" : "s"} · ` : ""}
                            {n ? `${n} file${n === 1 ? "" : "s"}` : "Empty"}
                          </small>
                        </span>
                      </button>
                      {organise && (
                        <button className="more" aria-label={`More for ${f.name}`} onClick={(e) => openMenu(e, f.id, true)}>
                          <Ic n="dots" s={16} w={2.4} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {view === "grid" && shown.length > 0 ? (
              <div className="ev-fx-tiles files">
                {shown.map((d) => (
                  <div key={d.id} className={`ev-fx-file ${sel.has(d.id) ? "on" : ""}`} {...dragProps(d.id)}>
                    <input type="checkbox" checked={sel.has(d.id)} onChange={() => toggle(d.id)} aria-label={`Select ${d.file_name}`} />
                    <button className="open" onClick={() => setDetail(d.id)}>
                      <span className={`ev-pdf big ${d.kind === "letter_of_grant" ? "red" : ""}`} aria-hidden="true">
                        {ext(d.file_name)}
                      </span>
                      <b title={d.file_name}>{d.file_name}</b>
                      <small>
                        {holderName(d.holder_id) || "Company"} · {typeText(d)}
                      </small>
                    </button>
                    <button className="more" aria-label={`More for ${d.file_name}`} onClick={(e) => openMenu(e, d.id, false)}>
                      <Ic n="dots" s={16} w={2.4} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ev-tablewrap">
                <table className="ev-table ev-fx-table">
                  <thead>
                    <tr>
                      <th className="ck">
                        <input type="checkbox" checked={allSel} disabled={!shown.length} onChange={() => setSel(allSel ? new Set() : new Set(shown.map((d) => d.id)))} aria-label="Select all" />
                      </th>
                      <Th k="name" sort={sort} setSort={setSort}>
                        Document
                      </Th>
                      <Th k="holder" sort={sort} setSort={setSort}>
                        Holder
                      </Th>
                      <Th k="type" sort={sort} setSort={setSort}>
                        Type
                      </Th>
                      <Th k="newest" alt="oldest" sort={sort} setSort={setSort}>
                        Added
                      </Th>
                      <Th k="size" sort={sort} setSort={setSort}>
                        Size
                      </Th>
                      <th className="ev-go" />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.length === 0 && (
                      <tr>
                        <td colSpan={7} className="ev-empty">
                          {searching ? "Nothing matches. Try a holder's name, “T2” or a certificate number." : subFolders.length || sectionTiles.length ? "No loose files here: open a folder above." : companyKind ? `No ${here.toLowerCase()} yet. Upload the signed copy so everyone finds it here.` : "None on file yet."}
                        </td>
                      </tr>
                    )}
                    {shown.map((d) => {
                      const h = d.holder_id ? byId.get(d.holder_id) : null;
                      const loc = searching ? [p.section === "all" ? TITLE[sectionOf(d.kind)] : "", ...pathTo(folders, folderOf(d, folders)).map((f) => f.name)].filter(Boolean).join(" › ") : "";
                      return (
                        <tr key={d.id} className={`${sel.has(d.id) ? "on" : ""} ${detail === d.id ? "focus" : ""}`} {...dragProps(d.id)}>
                          <td className="ck">
                            <input type="checkbox" checked={sel.has(d.id)} onChange={() => toggle(d.id)} aria-label={`Select ${d.file_name}`} />
                          </td>
                          <td>
                            <button className="ev-docname" onClick={() => setDetail(d.id)}>
                              <span className={`ev-pdf ${d.kind === "letter_of_grant" ? "red" : ""}`} aria-hidden="true">
                                {ext(d.file_name)}
                              </span>
                              <span>
                                <b>{d.file_name}</b>
                                <span className="ev-sub">
                                  {loc || (d.uploaded_by === "FD Sign" ? "✓ Signed through FD Sign" : "")}
                                </span>
                              </span>
                            </button>
                          </td>
                          <td className="nw">
                            {h ? (
                              <button className="ev-link" onClick={() => p.onHolder(h.id)}>
                                {h.legal_name?.trim() || h.name}
                              </button>
                            ) : (
                              <span className="ev-muted">Company</span>
                            )}
                          </td>
                          <td className="nw">{typeText(d)}</td>
                          <td className="ev-muted nw">{fmtDay(d.uploaded_at.slice(0, 10))}</td>
                          <td className="ev-muted nw">{fileSize(d.size_bytes) || "–"}</td>
                          <td className="ev-go">
                            <button onClick={(e) => openMenu(e, d.id, false)} aria-label={`More for ${d.file_name}`}>
                              <Ic n="dots" s={16} w={2.4} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {ready && !showTrash && (
          <div className="ev-regf">
            <span>{organise ? "Drag files onto a folder to move them. Tick several to move, download or delete them together." : "View only: you can open and download files."}</span>
            <button
              className="ev-link"
              onClick={() => {
                setShowTrash(true);
                setSel(new Set());
                void loadTrash();
              }}
            >
              Recently deleted
            </button>
          </div>
        )}
      </section>

      {/* ticked files */}
      {picked.length > 0 && !showTrash && (
        <div className="ev-fx-bulk" role="region" aria-label="Selected files">
          <span>
            <b>{picked.length}</b> selected
          </span>
          {organise && (
            <button className="ev-btn sm" disabled={working} onClick={() => setDialog({ k: "move", ids: picked.map((d) => d.id) })}>
              <Ic n="move" />
              Move to…
            </button>
          )}
          <button className="ev-btn sm" disabled={p.busy} onClick={() => p.onZip(picked, here)}>
            <Ic n="download" />
            Download as zip
          </button>
          {picked.some(may) && (
            <button className="ev-btn sm danger" disabled={working} onClick={() => setDialog({ k: "delete", ids: picked.map((d) => d.id) })}>
              <Ic n="trash" />
              Delete
            </button>
          )}
          <button className="ev-btn sm gold" onClick={() => setSel(new Set())}>
            Clear
          </button>
        </div>
      )}

      {/* ⋯ menu */}
      {menu && (
        <div className="ev-fx-menu" style={{ left: menu.x, top: menu.y }} onClick={(e) => e.stopPropagation()} role="menu">
          {menu.folder ? (
            <>
              <button role="menuitem" onClick={() => (setMenu(null), go(sub, menu.id))}>
                <Ic n="folder" /> Open
              </button>
              <button role="menuitem" onClick={() => (setMenu(null), setName(folders.find((f) => f.id === menu.id)?.name ?? ""), setDialog({ k: "renameFolder", id: menu.id }))}>
                <Ic n="pencil" /> Rename
              </button>
              <button role="menuitem" onClick={() => (setMenu(null), setDialog({ k: "move", ids: [], folder: menu.id }))}>
                <Ic n="move" /> Move to…
              </button>
              <hr />
              <button role="menuitem" className="danger" onClick={() => (setMenu(null), setDialog({ k: "deleteFolder", id: menu.id }))}>
                <Ic n="trash" /> Delete folder
              </button>
            </>
          ) : (
            (() => {
              const d = p.docs.find((x) => x.id === menu.id);
              if (!d) return null;
              return (
                <>
                  <button role="menuitem" onClick={() => (setMenu(null), p.onOpen(d))}>
                    <Ic n="download" /> Open
                  </button>
                  <button role="menuitem" onClick={() => (setMenu(null), setDetail(d.id))}>
                    <Ic n="info" /> Details
                  </button>
                  {organise && (
                    <>
                      <button role="menuitem" onClick={() => (setMenu(null), setName(d.file_name), setDialog({ k: "renameFile", id: d.id }))}>
                        <Ic n="pencil" /> Rename
                      </button>
                      <button role="menuitem" onClick={() => (setMenu(null), setDialog({ k: "move", ids: [d.id] }))}>
                        <Ic n="move" /> Move to…
                      </button>
                    </>
                  )}
                  {d.holder_id && (
                    <button role="menuitem" onClick={() => (setMenu(null), p.onHolder(d.holder_id!))}>
                      <Ic n="esop" /> Go to {byId.get(d.holder_id)?.name ?? "holder"}
                    </button>
                  )}
                  {may(d) && (
                    <>
                      <hr />
                      <button role="menuitem" className="danger" onClick={() => (setMenu(null), setDialog({ k: "delete", ids: [d.id] }))}>
                        <Ic n="trash" /> Delete
                      </button>
                    </>
                  )}
                </>
              );
            })()
          )}
        </div>
      )}

      {/* details */}
      {shownDetail && (
        <aside className="ev-fx-detail" aria-label="File details">
          <div className="hd">
            <span className={`ev-pdf big ${shownDetail.kind === "letter_of_grant" ? "red" : ""}`} aria-hidden="true">
              {ext(shownDetail.file_name)}
            </span>
            <b>{shownDetail.file_name}</b>
            <button className="x" onClick={() => setDetail(null)} aria-label="Close details">
              <Ic n="close" w={2} />
            </button>
          </div>
          <dl>
            <dt>Type</dt>
            <dd>{typeText(shownDetail)}</dd>
            <dt>Holder</dt>
            <dd>
              {shownDetail.holder_id ? (
                <button className="ev-link" onClick={() => p.onHolder(shownDetail.holder_id!)}>
                  {holderName(shownDetail.holder_id)}
                </button>
              ) : (
                "Company"
              )}
              {shownDetail.holder_id && byId.get(shownDetail.holder_id)?.batch != null ? ` · Batch ${byId.get(shownDetail.holder_id)!.batch}` : ""}
            </dd>
            <dt>Folder</dt>
            <dd>{[TITLE[sectionOf(shownDetail.kind)], ...pathTo(folders, folderOf(shownDetail, folders)).map((f) => f.name)].join(" › ")}</dd>
            <dt>Added</dt>
            <dd>{when(shownDetail.uploaded_at)}</dd>
            {(p.fdAdmin || shownDetail.uploaded_by === "FD Sign") && (
              <>
                <dt>Added by</dt>
                <dd>{shownDetail.uploaded_by === "FD Sign" ? "FD Sign (signed electronically)" : shownDetail.uploaded_by || "–"}</dd>
              </>
            )}
            <dt>Size</dt>
            <dd>{fileSize(shownDetail.size_bytes) || "–"}</dd>
          </dl>
          <div className="act">
            <button className="ev-btn sm gold" onClick={() => p.onOpen(shownDetail)}>
              <Ic n="download" /> Open
            </button>
            {organise && (
              <>
                <button className="ev-btn sm" onClick={() => (setName(shownDetail.file_name), setDialog({ k: "renameFile", id: shownDetail.id }))}>
                  <Ic n="pencil" /> Rename
                </button>
                <button className="ev-btn sm" onClick={() => setDialog({ k: "move", ids: [shownDetail.id] })}>
                  <Ic n="move" /> Move
                </button>
              </>
            )}
            {may(shownDetail) && (
              <button className="ev-btn sm danger" onClick={() => setDialog({ k: "delete", ids: [shownDetail.id] })}>
                <Ic n="trash" /> Delete
              </button>
            )}
          </div>
          {shownDetail.uploaded_by === "FD Sign" && !p.fdAdmin && <p className="ev-sub">Signed certificates can only be deleted by Founders Doc.</p>}
        </aside>
      )}

      {/* dialogs */}
      {dialog && (
        <div className="ev-fx-modal" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && setDialog(null)}>
          <div className="box">
            {(dialog.k === "newFolder" || dialog.k === "renameFolder" || dialog.k === "renameFile") && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (dialog.k === "newFolder") void newFolder(name);
                  else if (dialog.k === "renameFolder") void renameFolder(dialog.id, name);
                  else void renameFile(dialog.id, name);
                }}
              >
                <h3>{dialog.k === "newFolder" ? "New folder" : "Rename"}</h3>
                <p>{dialog.k === "newFolder" ? `In ${here}` : dialog.k === "renameFile" ? "Only the name shown here changes; the file itself stays the same." : "Its files and folders stay inside it."}</p>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.currentTarget.select()} maxLength={dialog.k === "renameFile" ? 200 : 80} aria-label="Name" />
                <div className="ev-fx-foot">
                  <button type="button" className="ev-btn" onClick={() => setDialog(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="ev-btn gold" disabled={working}>
                    {dialog.k === "newFolder" ? "Make folder" : "Save"}
                  </button>
                </div>
              </form>
            )}
            {dialog.k === "move" && (
              <MovePicker
                folders={folders}
                section={dialog.folder ? (folders.find((f) => f.id === dialog.folder)?.section ?? ctx) : sectionOf(p.docs.find((d) => d.id === dialog.ids[0])?.kind ?? ctx)}
                title={TITLE[dialog.folder ? (folders.find((f) => f.id === dialog.folder)?.section ?? ctx) : sectionOf(p.docs.find((d) => d.id === dialog.ids[0])?.kind ?? ctx)]}
                moving={dialog.folder ? `the folder “${folders.find((f) => f.id === dialog.folder)?.name ?? ""}”` : `${dialog.ids.length} file${dialog.ids.length === 1 ? "" : "s"}`}
                block={dialog.folder ?? null}
                busy={working}
                onCancel={() => setDialog(null)}
                onPick={(to) => void (dialog.folder ? moveFolder(dialog.folder, to) : moveFiles(dialog.ids, to))}
              />
            )}
            {dialog.k === "delete" && (
              <>
                <h3>
                  Delete {dialog.ids.length} file{dialog.ids.length === 1 ? "" : "s"}?
                </h3>
                <p>They go to Recently deleted, at the bottom of this page, where they can be restored.{p.docs.some((d) => dialog.ids.includes(d.id) && !may(d)) ? " Files you can't delete (such as signed certificates) are kept." : ""}</p>
                <div className="ev-fx-foot">
                  <button className="ev-btn" onClick={() => setDialog(null)}>
                    Cancel
                  </button>
                  <button className="ev-btn danger solid" disabled={working} onClick={() => void trashFiles(dialog.ids)}>
                    <Ic n="trash" /> Delete
                  </button>
                </div>
              </>
            )}
            {dialog.k === "deleteFolder" && (
              <>
                <h3>Delete the folder “{folders.find((f) => f.id === dialog.id)?.name}”?</h3>
                <p>No file is deleted: what&rsquo;s inside moves up one level.</p>
                <div className="ev-fx-foot">
                  <button className="ev-btn" onClick={() => setDialog(null)}>
                    Cancel
                  </button>
                  <button className="ev-btn danger solid" disabled={working} onClick={() => void deleteFolder(dialog.id)}>
                    Delete folder
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Th({ k, alt, sort, setSort, children }: { k: SortKey; alt?: SortKey; sort: SortKey; setSort: (k: SortKey) => void; children: React.ReactNode }) {
  const on = sort === k || sort === alt;
  return (
    <th aria-sort={on ? (sort === "oldest" || sort === "name" || sort === "holder" || sort === "type" ? "ascending" : "descending") : "none"}>
      <button className={`ev-fx-th ${on ? "on" : ""}`} onClick={() => setSort(on && alt ? (sort === k ? alt : k) : k)}>
        {children}
        {on && <Ic n={sort === "oldest" || sort === "name" || sort === "holder" || sort === "type" ? "up" : "down"} s={12} w={2.2} />}
      </button>
    </th>
  );
}

function MovePicker(p: { folders: Folder[]; section: DocSection; title: string; moving: string; block: string | null; busy: boolean; onCancel: () => void; onPick: (to: string | null) => void }) {
  const [to, setTo] = useState<string | null | undefined>(undefined);
  const blocked = (id: string) => !!p.block && !canMoveFolder(p.folders, p.block, id);
  const row = (f: Folder, depth: number): React.ReactNode => (
    <div key={f.id}>
      <button type="button" disabled={blocked(f.id)} className={to === f.id ? "on" : ""} style={{ paddingLeft: 10 + depth * 16 }} onClick={() => setTo(f.id)}>
        <FolderIcon small />
        {f.name}
      </button>
      {childFolders(p.folders, p.section, f.id).map((c) => row(c, depth + 1))}
    </div>
  );
  return (
    <>
      <h3>Move {p.moving}</h3>
      <p>Choose where it goes in {p.title}.</p>
      <div className="ev-fx-pick">
        <button type="button" className={to === null ? "on" : ""} onClick={() => setTo(null)}>
          <FolderIcon small auto />
          {p.title} (top level)
        </button>
        {childFolders(p.folders, p.section, null).map((f) => row(f, 1))}
        {!p.folders.some((f) => f.section === p.section) && <span className="ev-sub">No folders here yet: make one with “New folder”.</span>}
      </div>
      <div className="ev-fx-foot">
        <button type="button" className="ev-btn" onClick={p.onCancel}>
          Cancel
        </button>
        <button type="button" className="ev-btn gold" disabled={to === undefined || p.busy} onClick={() => p.onPick(to ?? null)}>
          Move here
        </button>
      </div>
    </>
  );
}

function TrashList(p: { items: Deleted[] | null; holderName: (id: string | null) => string; canRestore: boolean; fdAdmin: boolean; onRestore: (ids: string[]) => void; onForever: (ids: string[]) => void }) {
  if (!p.items) return <div className="ev-empty">Loading…</div>;
  if (!p.items.length) return <div className="ev-empty">Nothing deleted.</div>;
  return (
    <div className="ev-tablewrap">
      <table className="ev-table ev-fx-table">
        <thead>
          <tr>
            <th style={{ paddingLeft: 20 }}>Document</th>
            <th>Holder</th>
            <th>Deleted</th>
            {p.fdAdmin && <th>By</th>}
            <th />
          </tr>
        </thead>
        <tbody>
          {p.items.map((t) => (
            <tr key={t.id}>
              <td style={{ paddingLeft: 20 }}>
                <span className="ev-docname">
                  <span className="ev-pdf" aria-hidden="true">
                    {ext(t.file_name)}
                  </span>
                  <b>{t.file_name}</b>
                </span>
              </td>
              <td className="nw">{p.holderName(t.holder_id) || <span className="ev-muted">Company</span>}</td>
              <td className="ev-muted nw">{fmtDay(t.deleted_at.slice(0, 10))}</td>
              {p.fdAdmin && <td className="ev-muted nw">{t.deleted_by || "–"}</td>}
              <td className="nw" style={{ textAlign: "right", paddingRight: 16 }}>
                {p.canRestore && (
                  <button className="ev-btn sm" onClick={() => p.onRestore([t.id])}>
                    <Ic n="restore" /> Restore
                  </button>
                )}
                {p.fdAdmin && (
                  <button className="ev-btn sm danger" style={{ marginLeft: 6 }} onClick={() => p.onForever([t.id])}>
                    Delete forever
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FolderIcon({ auto, small }: { auto?: boolean; small?: boolean }) {
  return (
    <svg className={`ev-fx-ficon ${small ? "sm" : ""}`} viewBox="0 0 34 28" aria-hidden="true">
      <path fill={auto ? "#f3bf4b" : "#f7d488"} d="M0 4a3 3 0 0 1 3-3h9l3 3h16a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3z" />
      <path fill="#fff" opacity=".4" d="M0 9h34v2H0z" />
    </svg>
  );
}

const ext = (n: string) => (/\.([a-z0-9]{2,4})$/i.exec(n)?.[1] ?? "pdf").toUpperCase();

function read(k: string): string | null {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
}
function write(k: string, v: string) {
  try {
    window.localStorage.setItem(k, v);
  } catch {
    /* a private window: the choice just isn't remembered */
  }
}
