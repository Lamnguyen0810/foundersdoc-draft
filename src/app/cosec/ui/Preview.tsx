"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Icon from "./Icon";
import { fileName, previewKind } from "@/lib/cosec/downloads";

/**
 * 0442 (Rachel: "view only with a full preview. then if they want to download ... we can charge them like 2 dollars").
 * For a client's own login when paid downloads are on: a document opens in a full preview here, page by page, and
 * keeping a copy is a separate S$2 download (paid once per document per company). The team and a self-kept
 * dashboard's owner are not touched: their links open the file as before.
 */

const PdfPages = dynamic(() => import("@/app/sign/PdfPages"), { ssr: false, loading: () => <div className="fs-pages-wait">Loading the document…</div> });

export type DownloadMode = "free" | "soon" | "download" | "preview-or-pay";
type State = { mode: DownloadMode; price: string; paid: Set<string>; open: (path: string, title?: string) => void };

const Ctx = createContext<State>({ mode: "free", price: "S$2", paid: new Set(), open: () => undefined });
export const useDownloads = () => useContext(Ctx);

export function DownloadsProvider({ slug, client, children }: { slug: string; client: boolean; children: ReactNode }) {
  const [info, setInfo] = useState<{ mode: DownloadMode; price: string; paid: Set<string> }>({ mode: "free", price: "S$2", paid: new Set() });
  const [shown, setShown] = useState<{ path: string; title?: string } | null>(null);

  useEffect(() => {
    if (!client) return;
    let alive = true;
    fetch(`/api/cosec/files/buy?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { mode?: DownloadMode; price?: string; paid?: string[] } | null) => {
        if (alive && j?.mode) setInfo({ mode: j.mode, price: j.price ?? "S$2", paid: new Set(j.paid ?? []) });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [slug, client]);

  /* a link like documents?preview=<file> (from the "Download" page) opens that preview */
  useEffect(() => {
    if (info.mode !== "preview-or-pay") return;
    const want = new URLSearchParams(window.location.search).get("preview");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the link once
    if (want && want.startsWith(`${slug}/`) && previewKind(want)) setShown({ path: want });
  }, [info.mode, slug]);

  return (
    <Ctx.Provider value={{ ...info, open: (path, title) => setShown({ path, title }) }}>
      {children}
      {shown && <PreviewModal path={shown.path} title={shown.title} price={info.price} paid={info.paid.has(shown.path)} onClose={() => setShown(null)} />}
    </Ctx.Provider>
  );
}

/** the download button for a client: "Download" once paid, "Download · S$2" before (a form, so it works without script too) */
export function BuyButton({ path, price, paid, className = "cs-btn sm" }: { path: string; price: string; paid: boolean; className?: string }) {
  if (paid)
    return (
      <a className={className} href={`/api/cosec/files?path=${encodeURIComponent(path)}`} onClick={(e) => e.stopPropagation()}>
        <Icon name="download" size={13} /> Download
      </a>
    );
  return (
    <form method="post" action="/api/cosec/files/buy" onClick={(e) => e.stopPropagation()} style={{ display: "inline" }}>
      <input type="hidden" name="path" value={path} />
      <button className={className} type="submit" title={`Keep a copy: ${price}, paid once for your company`}>
        <Icon name="download" size={13} /> Download · {price}
      </button>
    </form>
  );
}

function PreviewModal({ path, title, price, paid, onClose }: { path: string; title?: string; price: string; paid: boolean; onClose: () => void }) {
  const kind = previewKind(path);
  const src = `/api/cosec/files?path=${encodeURIComponent(path)}&view=1`;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return createPortal(
    <div className="cs-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cs-modal cs-pv" role="dialog" aria-modal="true" aria-label={title ?? fileName(path)} onContextMenu={(e) => e.preventDefault()}>
        <div className="cs-modal-h">
          <h3>{title ?? fileName(path)}</h3>
          <button type="button" className="cs-icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        <div className="cs-modal-b cs-pv-b">
          {kind === "pdf" && <PdfPages src={src} />}
          {kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element -- a private file, shown as it is
            <img className="cs-pv-img" src={src} alt={title ?? fileName(path)} draggable={false} />
          )}
          {!kind && <p className="cs-note">This kind of file cannot be shown here. You can download it instead.</p>}
        </div>
        <div className="cs-modal-f">
          <span className="cs-note">{paid ? "You have already paid for this document." : `Free to read here. To keep a copy: ${price}, paid once for your company.`}</span>
          <BuyButton path={path} price={price} paid={paid} className="cs-btn gold" />
        </div>
      </div>
    </div>,
    document.body,
  );
}
