/**
 * 0322: copy pdf.js's standard fonts (Foxit / Liberation, free licences, shipped with pdfjs-dist) to
 * public/pdfjs/standard_fonts/, so the signing page draws a PDF's non-embedded Times / Arial / Courier text
 * with the same font on every phone and computer. Runs before `next dev` and `next build`.
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(root, "node_modules", "pdfjs-dist", "standard_fonts");
const to = join(root, "public", "pdfjs", "standard_fonts");
if (!existsSync(from)) {
  console.warn("[pdfjs-fonts] pdfjs-dist/standard_fonts not found: skipped");
} else {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  console.log("[pdfjs-fonts] copied to public/pdfjs/standard_fonts/");
}
