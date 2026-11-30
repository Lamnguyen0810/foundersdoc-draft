"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { readPdf, type PdfInfo } from "@/lib/sign/boxes";

/* The PDF drawn page by page (pdf.js, in the browser), each page with an
   overlay on top for the signature boxes. Box positions are fractions of the
   page (0–1, from the top-left), so they stay put at any zoom or screen size. */

type PdfJs = typeof import("pdfjs-dist");
let lib: Promise<PdfJs> | null = null;
function pdfjs(): Promise<PdfJs> {
  if (!lib) {
    lib = import("pdfjs-dist").then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      return m;
    });
  }
  return lib;
}

export type { PdfInfo, PdfText } from "@/lib/sign/boxes";
export { readPdf } from "@/lib/sign/boxes";

/**
 * 0322 (Rachel: "the Consti … feels different"): a PDF whose Times New Roman / Arial is not embedded was drawn
 * with whatever font the device has (on Android a different serif, so it looked re-typeset). pdf.js now uses its
 * own metric-compatible standard fonts (served from /pdfjs/standard_fonts/, copied from pdfjs-dist), so such
 * text looks the same on every phone and computer. Embedded fonts are drawn as they are, as before.
 */
const fonts = () => ({ standardFontDataUrl: `${window.location.origin}/pdfjs/standard_fonts/`, useSystemFonts: false });

export async function openPdf(src: Blob | string): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  if (typeof src === "string") return m.getDocument({ url: src, withCredentials: true, ...fonts() }).promise;
  return m.getDocument({ data: new Uint8Array(await src.arrayBuffer()), ...fonts() }).promise;
}

export default function PdfPages({
  src,
  overlay,
  onInfo,
  className,
}: {
  src: Blob | string;
  overlay?: (page: number) => ReactNode;
  onInfo?: (info: PdfInfo) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<{ src: Blob | string; doc: PDFDocumentProxy | null; sizes: Array<{ w: number; h: number }>; err: string } | null>(null);
  const [width, setWidth] = useState(0);
  const infoCb = useRef(onInfo);
  useEffect(() => {
    infoCb.current = onInfo;
  }, [onInfo]);
  const mine = loaded?.src === src ? loaded : null;
  const doc = mine?.doc ?? null;
  const sizes = mine?.sizes ?? [];
  const err = mine?.err ?? "";

  useEffect(() => {
    let alive = true;
    let loaded: PDFDocumentProxy | null = null;
    openPdf(src)
      .then(async (d) => {
        loaded = d;
        const info = await readPdf(d);
        if (!alive) return;
        setLoaded({ src, doc: d, sizes: info.pages, err: "" });
        infoCb.current?.(info);
      })
      .catch(() => alive && setLoaded({ src, doc: null, sizes: [], err: "This PDF could not be shown here. Use Download to read it." }));
    return () => {
      alive = false;
      void loaded?.destroy();
    };
  }, [src]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el);
    setWidth(Math.floor(el.clientWidth));
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={box} className={`fs-pages ${className ?? ""}`}>
      {err && <p className="fs-err">{err}</p>}
      {!doc && !err && <div className="fs-pages-wait">Loading the document…</div>}
      {doc &&
        width > 0 &&
        sizes.map((s, i) => (
          <div key={i} className="fs-page" style={{ aspectRatio: `${s.w} / ${s.h}` }} data-page={i + 1}>
            <PageCanvas doc={doc} page={i + 1} width={width} />
            <div className="fs-page-over">{overlay?.(i + 1)}</div>
            <span className="fs-page-no">
              {i + 1} / {sizes.length}
            </span>
          </div>
        ))}
    </div>
  );
}

function PageCanvas({ doc, page, width }: { doc: PDFDocumentProxy; page: number; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    let alive = true;
    void doc.getPage(page).then((p) => {
      const c = ref.current;
      if (!alive || !c) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const vp = p.getViewport({ scale: (width / p.getViewport({ scale: 1 }).width) * ratio });
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      const ctx = c.getContext("2d");
      if (!ctx) return;
      task = p.render({ canvasContext: ctx, viewport: vp });
      task.promise.catch(() => undefined);
    });
    return () => {
      alive = false;
      task?.cancel();
    };
  }, [doc, page, width]);
  return <canvas ref={ref} />;
}
