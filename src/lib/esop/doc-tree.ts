/**
 * 0338 (Lam, 4 Dec 2026): the document tabs of the ESOP dashboard organised like a file explorer:
 * folders in folders, sort, list or tiles, details, move, rename, delete (SQL 151).
 * Pure, so it can be tested; the page (DocsExplorer) only draws what this works out.
 */

export type DocSection = "letter_of_grant" | "certificate" | "esop_rules" | "resolution" | "all";
export const SECTIONS: DocSection[] = ["esop_rules", "resolution", "letter_of_grant", "certificate", "all"];

export interface Folder {
  id: string;
  company_id?: string;
  section: DocSection;
  parent_id: string | null;
  name: string;
  created_at?: string;
}

export interface TreeDoc {
  id: string;
  kind: string;
  file_name: string;
  uploaded_at: string;
  holder_id: string | null;
  tranche: number | null;
  size_bytes?: number | null;
  folder_id?: string | null;
  uploaded_by?: string | null;
}

/** the tab a file belongs to: its kind, or "All documents" for anything else */
export function sectionOf(kind: string): DocSection {
  return kind === "letter_of_grant" || kind === "certificate" || kind === "esop_rules" || kind === "resolution" ? kind : "all";
}

/** where a file sits in its tab: its folder when that folder is in the same tab, else the top level */
export function folderOf(d: TreeDoc, folders: Folder[]): string | null {
  if (!d.folder_id) return null;
  const f = folders.find((x) => x.id === d.folder_id);
  return f && f.section === sectionOf(d.kind) ? f.id : null;
}

export const childFolders = (folders: Folder[], section: DocSection, parent: string | null) =>
  folders.filter((f) => f.section === section && (f.parent_id ?? null) === parent).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));

/** a folder and every folder inside it */
export function within(folders: Folder[], id: string): Set<string> {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders)
      if (f.parent_id && out.has(f.parent_id) && !out.has(f.id)) {
        out.add(f.id);
        grew = true;
      }
  }
  return out;
}

/** top level first: [Folder A, Folder B] for a file in A › B */
export function pathTo(folders: Folder[], id: string | null): Folder[] {
  const out: Folder[] = [];
  const seen = new Set<string>();
  let f = id ? folders.find((x) => x.id === id) : undefined;
  while (f && !seen.has(f.id)) {
    seen.add(f.id);
    out.unshift(f);
    f = f.parent_id ? folders.find((x) => x.id === f!.parent_id) : undefined;
  }
  return out;
}

/** how many files a folder holds, inside folders too */
export function countIn(docs: TreeDoc[], folders: Folder[], id: string): number {
  const ids = within(folders, id);
  return docs.filter((d) => {
    const f = folderOf(d, folders);
    return f != null && ids.has(f);
  }).length;
}

/** may this folder move into that one? (same tab, and never into itself or a folder inside it) */
export function canMoveFolder(folders: Folder[], id: string, to: string | null): boolean {
  const f = folders.find((x) => x.id === id);
  if (!f) return false;
  if (to == null) return true;
  const t = folders.find((x) => x.id === to);
  return !!t && t.section === f.section && !within(folders, id).has(to);
}

export type SortKey = "name" | "newest" | "oldest" | "type" | "holder" | "size";
export const SORTS: Array<[SortKey, string]> = [
  ["name", "Name A–Z"],
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["type", "Type"],
  ["holder", "Holder"],
  ["size", "Largest first"],
];

/** sorted for the list; names compare with numbers in order ("Tranche 2" before "Tranche 10") */
export function sortDocs<T extends TreeDoc>(docs: T[], key: SortKey, holderName: (id: string | null) => string = () => ""): T[] {
  const name = (a: T, b: T) => a.file_name.localeCompare(b.file_name, undefined, { numeric: true, sensitivity: "base" });
  const cmp: Record<SortKey, (a: T, b: T) => number> = {
    name,
    newest: (a, b) => b.uploaded_at.localeCompare(a.uploaded_at) || name(a, b),
    oldest: (a, b) => a.uploaded_at.localeCompare(b.uploaded_at) || name(a, b),
    type: (a, b) => a.kind.localeCompare(b.kind) || (a.tranche ?? 0) - (b.tranche ?? 0) || name(a, b),
    holder: (a, b) => holderName(a.holder_id).localeCompare(holderName(b.holder_id)) || (a.tranche ?? 0) - (b.tranche ?? 0) || name(a, b),
    size: (a, b) => (b.size_bytes ?? 0) - (a.size_bytes ?? 0) || name(a, b),
  };
  return [...docs].sort(cmp[key]);
}

export type FileDelete = "fd" | "admins" | "editors";
export const FILE_DELETE_TEXT: Record<FileDelete, string> = {
  fd: "Founders Doc only",
  admins: "Admins",
  editors: "Admins and Editors",
};

/** the same rule as SQL 151's esop_can_delete_file, for showing or hiding Delete */
export function canDelete(o: { fdAdmin: boolean; canManage: boolean; canEdit: boolean; setting: FileDelete | null }, d: Pick<TreeDoc, "uploaded_by">): boolean {
  if (o.fdAdmin) return true;
  if ((d.uploaded_by ?? "") === "FD Sign") return false;
  if (o.setting === "editors") return o.canEdit;
  if (o.setting === "admins") return o.canManage;
  return false;
}

/** a folder name as saved: trimmed, one line, at most 80 characters; "" when there is nothing */
export const cleanFolderName = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 80);

/** a file's new name keeps its extension when the person leaves it off */
export function cleanFileName(next: string, old: string): string {
  const n = next.replace(/[\r\n\t]+/g, " ").trim().slice(0, 200);
  if (!n) return old;
  const ext = /\.[a-z0-9]{2,5}$/i.exec(old)?.[0] ?? "";
  return ext && !n.toLowerCase().endsWith(ext.toLowerCase()) ? `${n.slice(0, 200 - ext.length)}${ext}` : n;
}
