import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readPdf } from "./boxes";
import { asset, signFonts } from "./certificate";
import { openPdfNode } from "./pdfjs-node";
import { formSpots, type FormSpots, type SignForm, type Spot } from "./forms";

/**
 * 0347: the PDF behind an FD Sign link, ready to send: the letter from public/ with Founders Doc's
 * signature already on it, and where the client's boxes go (read from the letter's own text).
 * Worked out once per server for each link; every client then gets their own copy.
 */
const ready = new Map<string, { bytes: Uint8Array; spots: FormSpots }>();

/** Founders Doc's typed signature, drawn into its spot (the same look as a typed signature on FD Sign). */
async function signForFd(
  bytes: Uint8Array,
  spot: Spot,
  name: string,
  origin: string,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  doc.registerFontkit(fontkit);
  const fonts = await signFonts(origin).catch(() => null);
  const script = fonts
    ? await doc.embedFont(fonts.script, { subset: true })
    : await doc.embedFont(StandardFonts.TimesRomanItalic);
  const page = doc.getPage(spot.page - 1);
  const box = page.getCropBox();
  const x = box.x + spot.x * box.width;
  const w = spot.w * box.width;
  const h = spot.h * box.height;
  const y = box.y + box.height - (spot.y + spot.h) * box.height;
  let size = Math.min(h * 0.8, 24);
  while (size > 8 && script.widthOfTextAtSize(name, size) > w) size -= 0.5;
  page.drawText(name, {
    x,
    y: y + (h - size) / 2 + size * 0.22,
    size,
    font: script,
    color: rgb(0.05, 0.1, 0.35),
  });
  return doc.save();
}

/** The letter for a link with Founders Doc's signature on it, and the spots for the client's boxes. Null when it can't be read. */
export async function formPdf(
  form: SignForm,
  origin: string,
): Promise<{ bytes: Uint8Array; spots: FormSpots } | null> {
  const hit = ready.get(form.slug);
  if (hit) return hit;
  const original = await asset(form.pdf, origin);
  if (!original) return null;
  const pdf = await openPdfNode(original);
  let spots: FormSpots | null = null;
  try {
    spots = formSpots(
      (await readPdf(pdf as unknown as Parameters<typeof readPdf>[0])).texts,
    );
  } finally {
    void pdf.destroy();
  }
  if (!spots) return null;
  const bytes = spots.fd
    ? await signForFd(original, spots.fd, form.fdSignatory.name, origin)
    : original;
  const out = { bytes, spots };
  ready.set(form.slug, out);
  return out;
}
