import { test } from "node:test";
import assert from "node:assert/strict";
import { acceptsFile, pickFileInput } from "./file-drop";

/* A few fake elements, enough for the walk up the page. */
type Fake = { tagName: string; parentElement: Fake | null; type?: string; disabled?: boolean; htmlFor?: string; kids: Fake[]; ownerDocument?: { getElementById: (id: string) => Fake | null }; id?: string; querySelectorAll: (s: string) => Fake[] };
function el(tagName: string, kids: Fake[] = [], extra: Partial<Fake> = {}): Fake {
  const n: Fake = {
    tagName,
    parentElement: null,
    kids,
    ...extra,
    querySelectorAll() {
      const out: Fake[] = [];
      const walk = (x: Fake) => x.kids.forEach((k) => (k.tagName === "INPUT" && k.type === "file" && out.push(k), walk(k)));
      walk(n);
      return out;
    },
  };
  kids.forEach((k) => (k.parentElement = n));
  return n;
}
const file = (extra: Partial<Fake> = {}) => el("INPUT", [], { type: "file", ...extra });

test("a file dropped on an upload button reaches its hidden input", () => {
  const input = file();
  const button = el("BUTTON");
  const card = el("DIV", [el("DIV", [button, input])]);
  el("BODY", [card]);
  const hit = pickFileInput(button as unknown as EventTarget);
  assert.equal(hit?.input, input);
});

test("two uploads side by side: only the one under the pointer is picked", () => {
  const a = file();
  const b = file();
  const zoneA = el("LABEL", [el("SPAN"), a]);
  const zoneB = el("LABEL", [el("SPAN"), b]);
  const row = el("DIV", [zoneA, zoneB]);
  el("BODY", [row]);
  assert.equal(pickFileInput(zoneA.kids[0] as unknown as EventTarget)?.input, a);
  assert.equal(pickFileInput(zoneB.kids[0] as unknown as EventTarget)?.input, b);
  /* dropped on the row itself: it holds two, so nothing */
  assert.equal(pickFileInput(row as unknown as EventTarget), null);
});

test("a switched-off upload, or none near, takes nothing", () => {
  const off = file({ disabled: true });
  const span = el("SPAN");
  el("BODY", [el("DIV", [span, off])]);
  assert.equal(pickFileInput(span as unknown as EventTarget), null);
  const far = el("P");
  let top = el("DIV", [far]);
  for (let i = 0; i < 8; i++) top = el("DIV", [top]);
  el("BODY", [el("DIV", [top, file()])]);
  assert.equal(pickFileInput(far as unknown as EventTarget), null);
});

test("a label pointing at its input with for=", () => {
  const input = file({ id: "up" });
  const doc = { getElementById: (id: string) => (id === "up" ? input : null) };
  const label = el("LABEL", [el("SPAN")], { htmlFor: "up", ownerDocument: doc });
  el("BODY", [el("DIV", [label]), el("DIV", [input])]);
  assert.equal(pickFileInput(label.kids[0] as unknown as EventTarget)?.input, input);
});

test("the input's accept list", () => {
  const pdf = { name: "Constitution.PDF", type: "application/pdf" };
  const docx = { name: "Minutes.docx", type: "" };
  const png = { name: "logo.png", type: "image/png" };
  assert.ok(acceptsFile("", png));
  assert.ok(acceptsFile(".pdf,.docx", pdf));
  assert.ok(acceptsFile(".pdf,.docx", docx));
  assert.ok(!acceptsFile(".pdf,.docx", png));
  assert.ok(acceptsFile("image/*", png));
  assert.ok(!acceptsFile("image/*", pdf));
  assert.ok(acceptsFile("application/pdf", pdf));
  /* no type given by the system: a type rule cannot be checked, so the page's own check decides */
  assert.ok(acceptsFile("application/vnd.openxmlformats-officedocument.wordprocessingml.document", docx));
});

test("which buttons count as upload buttons", async () => {
  const { looksLikeUpload } = await import("./file-drop");
  for (const t of ["Upload", "⬆ Bulk upload (FD)", "Attach a file", "Import holders (CSV)", "Add files", "Upload a signed certificate", "Change logo"]) assert.ok(looksLikeUpload(t), t);
  for (const t of ["Delete", "Send for signing", "Save", "Generate document", "Download Word", "Review the constitution"]) assert.ok(!looksLikeUpload(t), t);
});
