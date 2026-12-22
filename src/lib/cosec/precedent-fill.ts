import { readFile } from "node:fs/promises";
import path from "node:path";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { clean, type Values } from "./generate";
import { precedentById } from "./precedents";
import type { CosecCompany } from "./types";

/**
 * Fills a precedent (0426). The template's tags are replaced and nothing else in the file is touched, so
 * the Word file keeps the precedent's fonts, spacing, header, footer and layout exactly. Server only: the
 * templates live in private/cosec-templates (never a public file).
 */

export const TEMPLATES_DIR = "private/cosec-templates";

export async function templateBytes(file: string): Promise<Buffer> {
  if (!/^[a-z0-9-]+\.docx$/.test(file)) throw new Error("Bad template name.");
  return readFile(path.join(process.cwd(), TEMPLATES_DIR, file));
}

/** The filled Word file and its name; null for an unknown precedent. */
export async function fillPrecedent(c: CosecCompany, id: string, values: Values, today: string, bytes?: Buffer): Promise<{ file: Buffer; name: string } | null> {
  const def = precedentById(id);
  if (!def) return null;
  const v = { ...def.defaults(c, today), ...clean(values) };
  const zip = new PizZip(bytes ?? (await templateBytes(def.file)));
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true, nullGetter: () => "" });
  doc.render(def.data(c, v));
  const file = doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" }) as Buffer;
  return { file, name: def.fileName(c, v) };
}
