"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Mark } from "@/lib/sign/signed-check";

/**
 * 0349: what an uploaded PDF has that may be a signature, read with pdf.js in the browser:
 * the images on each page (where they are drawn), ink and stamp notes, and signed signature
 * fields. lib/sign/signed-check.ts decides which of them look like a signature.
 */
type M = [number, number, number, number, number, number];
const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

export async function scanMarks(
  doc: PDFDocumentProxy,
  maxPages = 40,
): Promise<Mark[]> {
  const { OPS } = await import("pdfjs-dist");
  const out: Mark[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, maxPages); p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const frac = (pts: Array<[number, number]>) => {
      const v = pts.map(([x, y]) => vp.convertToViewportPoint(x, y));
      const xs = v.map((q) => q[0]);
      const ys = v.map((q) => q[1]);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return {
        x: x / vp.width,
        y: y / vp.height,
        w: (Math.max(...xs) - x) / vp.width,
        h: (Math.max(...ys) - y) / vp.height,
      };
    };

    for (const a of (await page.getAnnotations().catch(() => [])) as Array<{
      subtype?: string;
      fieldType?: string;
      fieldValue?: unknown;
      rect?: number[];
    }>) {
      const r = a.rect;
      if (!r || r.length !== 4) continue;
      const box = frac([
        [r[0], r[1]],
        [r[2], r[3]],
      ]);
      if (a.subtype === "Ink") out.push({ page: p, ...box, kind: "ink" });
      else if (a.subtype === "Stamp")
        out.push({ page: p, ...box, kind: "stamp" });
      else if (a.subtype === "Widget" && a.fieldType === "Sig" && a.fieldValue)
        out.push({ page: p, ...box, kind: "signed-field" });
    }

    const ops = await page.getOperatorList().catch(() => null);
    if (!ops) continue;
    let ctm: M = [1, 0, 0, 1, 0, 0];
    const stack: M[] = [];
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i] as unknown[];
      if (fn === OPS.save) stack.push(ctm);
      else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
      else if (fn === OPS.transform) ctm = mul(ctm, args as unknown as M);
      else if (fn === OPS.paintFormXObjectBegin) {
        stack.push(ctm);
        const m = args?.[0] as number[] | null;
        if (Array.isArray(m) && m.length === 6) ctm = mul(ctm, m as M);
      } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
      else if (
        fn === OPS.paintImageXObject ||
        fn === OPS.paintInlineImageXObject ||
        fn === OPS.paintImageMaskXObject
      ) {
        const corner = (x: number, y: number): [number, number] => [
          ctm[0] * x + ctm[2] * y + ctm[4],
          ctm[1] * x + ctm[3] * y + ctm[5],
        ];
        out.push({
          page: p,
          ...frac([corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)]),
          kind: "image",
        });
      }
    }
    page.cleanup();
  }
  return out;
}
