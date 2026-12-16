import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readPdf } from "./boxes";
import { signFonts } from "./certificate";
import { openPdfNode } from "./pdfjs-node";
import { PRIVATE_FORMS_DIR, signForm } from "./forms";
import { codeLink, senderSpots, type SignLink } from "./links";
import { linkStore } from "./links-store";
import { checkFirst } from "./link-first";

/**
 * 0347 · 0348 · 0349: the document behind an FD Sign link, ready to send. A link set up on the
 * dashboard (sign_links, SQL 153 · 154) comes first; the 0347 Letter of Engagement
 * (lib/sign/forms.ts) is the fallback until it is moved there. When the sender signs once ("once"),
 * their signature (drawn, or their typed name) is put on once per version of the link and kept in
 * memory, so every person then gets their own copy quickly.
 */

type Spot = { page: number; x: number; y: number; w: number; h: number };

/** The sender's signature drawn into each of its spots: their drawn signature, or their typed name (as on FD Sign). */
export async function signOnce(
  bytes: Uint8Array,
  spots: Spot[],
  name: string,
  origin: string,
  png: Uint8Array | null = null,
): Promise<Uint8Array> {
  if (!spots.length) return bytes;
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  doc.registerFontkit(fontkit);
  const img = png ? await doc.embedPng(png).catch(() => null) : null;
  const fonts = img ? null : await signFonts(origin).catch(() => null);
  const script = img
    ? null
    : fonts
      ? await doc.embedFont(fonts.script, { subset: true })
      : await doc.embedFont(StandardFonts.TimesRomanItalic);
  for (const spot of spots) {
    const page = doc.getPage(spot.page - 1);
    if (!page) continue;
    const box = page.getCropBox();
    const x = box.x + spot.x * box.width;
    const w = spot.w * box.width;
    const h = spot.h * box.height;
    const y = box.y + box.height - (spot.y + spot.h) * box.height;
    if (img) {
      const scale = Math.min(w / img.width, h / img.height);
      page.drawImage(img, {
        x,
        y: y + (h - img.height * scale) / 2,
        width: img.width * scale,
        height: img.height * scale,
      });
    } else if (script) {
      let size = Math.min(h * 0.8, 24);
      while (size > 8 && script.widthOfTextAtSize(name, size) > w) size -= 0.5;
      page.drawText(name, {
        x,
        y: y + (h - size) / 2 + size * 0.22,
        size,
        font: script,
        color: rgb(0.05, 0.1, 0.35),
      });
    }
  }
  return doc.save();
}
/** 0348's name */
export const signForFd = signOnce;

const code = new Map<string, { link: SignLink; original: Uint8Array }>();

const privateCache = new Map<string, Uint8Array>();
/** 0397: a built-in form's PDF, from private/sign-forms (never a public URL). */
export async function privateForm(file: string): Promise<Uint8Array | null> {
  const name = path.basename(file);
  const hit = privateCache.get(name);
  if (hit) return hit;
  try {
    const bytes = new Uint8Array(await readFile(path.join(process.cwd(), PRIVATE_FORMS_DIR, name)));
    privateCache.set(name, bytes);
    return bytes;
  } catch {
    return null;
  }
}

/** The 0347 Letter of Engagement as a link (its boxes read from the letter's own text). */
export async function codeFormLink(
  slug: string,
): Promise<{ link: SignLink; original: Uint8Array } | null> {
  const hit = code.get(slug);
  if (hit) return hit;
  const form = signForm(slug);
  if (!form) return null;
  const original = await privateForm(form.pdf);
  if (!original) return null;
  const pdf = await openPdfNode(original);
  let link: SignLink | null = null;
  try {
    const info = await readPdf(pdf as unknown as Parameters<typeof readPdf>[0]);
    link = codeLink(form, info.texts, info.pages.length);
  } finally {
    void pdf.destroy();
  }
  if (!link) return null;
  const out = { link, original };
  code.set(slug, out);
  return out;
}

/** A link by its address: one set up on the dashboard, else the built-in Letter of Engagement. "paused" when switched off. */
export async function resolveLink(
  slug: string,
): Promise<{ link: SignLink; original: Uint8Array } | "paused" | "waiting" | null> {
  const store = linkStore();
  if (store) {
    let link = await store.get(slug).catch(() => null);
    if (link) {
      if (!link.active) return "paused";
      /* 0353: waiting for someone to sign once first: live as soon as they have */
      if (link.first.mode === "invite") {
        link = await checkFirst(link).catch(() => link!);
        if (link.first.mode === "invite") return "waiting";
      }
      const original = await store.pdf(slug).catch(() => null);
      if (original) return { link, original };
    }
  }
  return codeFormLink(slug);
}

const signed = new Map<string, Uint8Array>();

/** The document each person signs: with the sender's signature already on it when they sign once. */
export async function linkPdf(
  link: SignLink,
  original: Uint8Array,
  origin: string,
): Promise<Uint8Array> {
  if (link.first.mode !== "once") return original;
  const key = `${link.slug}:${link.updatedAt ?? "code"}`;
  const hit = signed.get(key);
  if (hit) return hit;
  const png =
    link.owner || link.updatedAt
      ? await linkStore()
          ?.signature(link.slug)
          .catch(() => null)
      : null;
  const bytes = await signOnce(
    original,
    senderSpots(link),
    link.first.name ?? link.owner?.name ?? "",
    origin,
    png ?? null,
  );
  if (signed.size > 50) signed.clear();
  signed.set(key, bytes);
  return bytes;
}

/**
 * 0350 · 0351: a supporting document the person adds on the link's page (their ACRA BizFile): its pages,
 * or the photo / scan on a page of its own, put after the document they sign, so it travels with the
 * signed copy. 0351 (Lam's test): up to 30 pages, and why it can't be attached when it can't: a
 * password-protected PDF ("locked"), too many pages ("pages"), or a file that can't be read ("broken").
 */
export const SUPPORT_MAX_PAGES = 30;
export async function appendSupport(
  bytes: Uint8Array,
  file: { bytes: Uint8Array; type: "pdf" | "png" | "jpg" },
): Promise<{ bytes: Uint8Array } | { error: "locked" | "pages" | "broken" }> {
  let add: PDFDocument | null = null;
  if (file.type === "pdf") {
    try {
      add = await PDFDocument.load(file.bytes);
    } catch (e) {
      return {
        error:
          e instanceof Error && /encrypt/i.test(`${e.name} ${e.message}`)
            ? "locked"
            : "broken",
      };
    }
    if (add.getPageCount() > SUPPORT_MAX_PAGES) return { error: "pages" };
  }
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    if (add) {
      for (const p of await doc.copyPages(add, add.getPageIndices()))
        doc.addPage(p);
    } else {
      const img =
        file.type === "png"
          ? await doc.embedPng(file.bytes)
          : await doc.embedJpg(file.bytes);
      const [W, H, M] = [595.28, 841.89, 36];
      const page = doc.addPage([W, H]);
      const scale = Math.min(
        (W - M * 2) / img.width,
        (H - M * 2) / img.height,
        1,
      );
      page.drawImage(img, {
        x: (W - img.width * scale) / 2,
        y: H - M - img.height * scale,
        width: img.width * scale,
        height: img.height * scale,
      });
    }
    return { bytes: await doc.save() };
  } catch (e) {
    console.error("[sign] attaching the BizFile failed:", e);
    return { error: "broken" };
  }
}
