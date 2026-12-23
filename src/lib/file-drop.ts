/**
 * Drag and drop for every upload (0430), the parts that need no browser events (tested in file-drop.test.ts).
 */

/** How far up from the pointer to look for an upload: far enough for a button, its label and its card, not the whole page. */
export const DROP_DEPTH = 6;

type El = { parentElement?: El | null };
type Input = HTMLInputElement;

const usable = (i: Input) => !i.disabled && i.type === "file";

/**
 * The upload under the pointer: the nearest element (at most DROP_DEPTH levels up) that is, or holds exactly one,
 * usable file input. More than one file input at a level means the drop is ambiguous there, so nothing is picked.
 * An input's own <label for="…"> counts too.
 */
export function pickFileInput(target: EventTarget | null): { input: Input; zone: HTMLElement } | null {
  let el = target as unknown as El | null;
  for (let depth = 0; el && depth <= DROP_DEPTH; depth++, el = el.parentElement ?? null) {
    const node = el as unknown as HTMLElement;
    if (node.tagName === "INPUT" && usable(node as Input)) return { input: node as Input, zone: (node.parentElement as HTMLElement) ?? node };
    if (node.tagName === "LABEL") {
      const forId = (node as HTMLLabelElement).htmlFor;
      const byFor = forId ? (node.ownerDocument?.getElementById(forId) as Input | null) : null;
      if (byFor && byFor.tagName === "INPUT" && usable(byFor)) return { input: byFor, zone: node };
    }
    if (typeof node.querySelectorAll === "function") {
      const inputs = Array.from(node.querySelectorAll<Input>('input[type="file"]')).filter(usable);
      if (inputs.length === 1) return { input: inputs[0], zone: node };
      if (inputs.length > 1) return null;
    }
    if (node.tagName === "BODY" || node.tagName === "MAIN" || node.tagName === "HTML") return null;
  }
  return null;
}

/** Does a file match an input's accept list (".pdf,.docx,image/*,application/pdf")? An empty list accepts anything. */
export function acceptsFile(accept: string, f: { name: string; type: string }): boolean {
  const rules = (accept ?? "")
    .split(",")
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  if (!rules.length) return true;
  const name = f.name.toLowerCase();
  const type = (f.type ?? "").toLowerCase();
  /* some systems give no type for a dragged file (often .docx): then only the name can be checked, and a type rule is not used against it */
  return rules.some((r) => (r.startsWith(".") ? name.endsWith(r) : !type ? true : r.endsWith("/*") ? type.startsWith(r.slice(0, -1)) : type === r));
}

/** Words that mark a button as one that opens the folder window (upload, attach, import…), read from its text, title and label. */
const UPLOAD_WORDS = /\b(upload|attach|import|add files?|choose (a )?files?|browse|select (a )?files?|replace (the )?file|csv|logo|screenshot|photo|picture)\b|⬆/i;
export const looksLikeUpload = (text: string) => UPLOAD_WORDS.test(text.replace(/\s+/g, " "));

/** The upload button under the pointer (a <button>, or role="button"), if its words say it opens the folder window. */
export function pickUploadButton(target: EventTarget | null): HTMLElement | null {
  const start = target as unknown as { closest?: (s: string) => HTMLElement | null } | null;
  const btn = start && typeof start.closest === "function" ? start.closest('button, [role="button"]') : null;
  if (!btn || (btn as HTMLButtonElement).disabled || btn.getAttribute("aria-disabled") === "true") return null;
  const words = [btn.textContent ?? "", btn.getAttribute("title") ?? "", btn.getAttribute("aria-label") ?? ""].join(" ");
  return looksLikeUpload(words) ? btn : null;
}
