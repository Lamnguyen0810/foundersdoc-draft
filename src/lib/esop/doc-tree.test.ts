import { test } from "node:test";
import assert from "node:assert/strict";
import { canDelete, canMoveFolder, childFolders, cleanFileName, cleanFolderName, countIn, folderOf, pathTo, sectionOf, sortDocs, type Folder, type TreeDoc } from "./doc-tree";

/* 0338: sample names only */
const folders: Folder[] = [
  { id: "a", section: "certificate", parent_id: null, name: "Batch 8" },
  { id: "b", section: "certificate", parent_id: "a", name: "Tranche 2" },
  { id: "c", section: "certificate", parent_id: "a", name: "Tranche 10" },
  { id: "r", section: "resolution", parent_id: null, name: "2024" },
];
const doc = (id: string, o: Partial<TreeDoc> = {}): TreeDoc => ({ id, kind: "certificate", file_name: `${id}.pdf`, uploaded_at: "2026-12-01T00:00:00Z", holder_id: null, tranche: null, ...o });

test("each file belongs to its tab; a folder from another tab is ignored", () => {
  assert.equal(sectionOf("letter_of_grant"), "letter_of_grant");
  assert.equal(sectionOf("other"), "all");
  assert.equal(folderOf(doc("x", { folder_id: "b" }), folders), "b");
  assert.equal(folderOf(doc("x", { folder_id: "r" }), folders), null);
  assert.equal(folderOf(doc("x", { folder_id: "gone" }), folders), null);
});

test("folders in folders: children in number order, the path and counts", () => {
  assert.deepEqual(childFolders(folders, "certificate", "a").map((f) => f.name), ["Tranche 2", "Tranche 10"]);
  assert.deepEqual(pathTo(folders, "b").map((f) => f.name), ["Batch 8", "Tranche 2"]);
  const docs = [doc("1", { folder_id: "b" }), doc("2", { folder_id: "c" }), doc("3"), doc("4", { folder_id: "a" })];
  assert.equal(countIn(docs, folders, "a"), 3);
  assert.equal(countIn(docs, folders, "b"), 1);
});

test("a folder never moves into itself, a folder inside it, or another tab", () => {
  assert.equal(canMoveFolder(folders, "a", "b"), false);
  assert.equal(canMoveFolder(folders, "a", "a"), false);
  assert.equal(canMoveFolder(folders, "b", "r"), false);
  assert.equal(canMoveFolder(folders, "c", "b"), true);
  assert.equal(canMoveFolder(folders, "b", null), true);
});

test("sorting: names with numbers in order, newest, holder, size", () => {
  const d = [doc("Tranche 10", { uploaded_at: "2026-01-01", size_bytes: 5 }), doc("Tranche 2", { uploaded_at: "2026-03-01", size_bytes: 9 }), doc("Tranche 1", { uploaded_at: "2026-02-01", size_bytes: 1 })];
  assert.deepEqual(sortDocs(d, "name").map((x) => x.id), ["Tranche 1", "Tranche 2", "Tranche 10"]);
  assert.deepEqual(sortDocs(d, "newest").map((x) => x.id), ["Tranche 2", "Tranche 1", "Tranche 10"]);
  assert.deepEqual(sortDocs(d, "oldest").map((x) => x.id), ["Tranche 10", "Tranche 1", "Tranche 2"]);
  assert.deepEqual(sortDocs(d, "size").map((x) => x.id), ["Tranche 2", "Tranche 10", "Tranche 1"]);
  const h = [doc("x", { holder_id: "2" }), doc("y", { holder_id: "1" })];
  assert.deepEqual(sortDocs(h, "holder", (id) => (id === "1" ? "Alex" : "Bea")).map((x) => x.id), ["y", "x"]);
});

test("who may delete: the Settings choice, View only never, FD Sign's certificates Founders Doc only", () => {
  const upload = { uploaded_by: "someone@example.com" };
  const signed = { uploaded_by: "FD Sign" };
  assert.equal(canDelete({ fdAdmin: true, canManage: false, canEdit: false, setting: "fd" }, signed), true);
  assert.equal(canDelete({ fdAdmin: false, canManage: true, canEdit: true, setting: "fd" }, upload), false);
  assert.equal(canDelete({ fdAdmin: false, canManage: true, canEdit: true, setting: "admins" }, upload), true);
  assert.equal(canDelete({ fdAdmin: false, canManage: false, canEdit: true, setting: "admins" }, upload), false);
  assert.equal(canDelete({ fdAdmin: false, canManage: false, canEdit: true, setting: "editors" }, upload), true);
  assert.equal(canDelete({ fdAdmin: false, canManage: false, canEdit: false, setting: "editors" }, upload), false);
  assert.equal(canDelete({ fdAdmin: false, canManage: true, canEdit: true, setting: "editors" }, signed), false);
  assert.equal(canDelete({ fdAdmin: false, canManage: true, canEdit: true, setting: null }, upload), false);
});

test("names: folder names tidied, a file keeps its extension", () => {
  assert.equal(cleanFolderName("  Batch   8 \n"), "Batch 8");
  assert.equal(cleanFileName("Alex - Letter of Grant", "scan.pdf"), "Alex - Letter of Grant.pdf");
  assert.equal(cleanFileName("Alex.PDF", "scan.pdf"), "Alex.PDF");
  assert.equal(cleanFileName("   ", "scan.pdf"), "scan.pdf");
});
