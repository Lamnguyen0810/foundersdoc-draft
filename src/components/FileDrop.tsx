"use client";

import { useEffect } from "react";
import { acceptsFile, pickFileInput, pickUploadButton } from "@/lib/file-drop";

/**
 * Drag and drop for every upload on FD AI (0430). Most upload buttons open the folder only: this makes each of
 * them take a file dragged onto it as well, with nothing to change in each page.
 *
 * While a file is dragged over the page, the upload under the pointer is found (lib/file-drop.ts: the nearest
 * element that holds one file input, a few levels up at most) and outlined. Dropping hands the files to that
 * input and fires its "change" event, exactly as if they had been picked in the folder window, so each page's
 * own checks (type, size, how many) still apply. An upload that already handles its own drop is left alone, and
 * a file dropped anywhere else no longer makes the browser leave the page to open it.
 *
 * Some upload buttons open a file input kept elsewhere on the page, after noting what the file is for (which
 * holder, which folder). For those, the button's own click is run with the folder window held back: when it
 * asks its file input to open, the dropped files are handed to that input instead. Only a button whose words
 * say it uploads (upload, attach, import…) is run this way.
 */

/** Hand files to a file input as if picked in the folder window: its accept list and single/multiple are kept. */
function give(input: HTMLInputElement, all: File[]): boolean {
  const files = all.filter((f) => acceptsFile(input.accept, f));
  if (!files.length) return false;
  const dt = new DataTransfer();
  for (const f of input.multiple ? files : files.slice(0, 1)) dt.items.add(f);
  input.files = dt.files;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

/** Run an upload button's own click, catching the file input it opens (the folder window never shows). */
function viaButton(btn: HTMLElement, files: File[]): boolean {
  const proto = HTMLInputElement.prototype;
  const open = proto.click;
  let caught = false;
  proto.click = function (this: HTMLInputElement) {
    if (this.type === "file" && !caught) {
      caught = true;
      give(this, files);
      return;
    }
    return open.call(this);
  };
  try {
    btn.click();
  } finally {
    proto.click = open;
  }
  return caught;
}
export default function FileDrop() {
  useEffect(() => {
    let lit: HTMLElement | null = null;
    const light = (el: HTMLElement | null) => {
      if (lit === el) return;
      lit?.classList.remove("fd-drop-over");
      lit = el;
      el?.classList.add("fd-drop-over");
    };
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");

    const over = (e: DragEvent) => {
      if (!hasFiles(e) || !e.dataTransfer) return;
      if (e.defaultPrevented) return light(null); /* the page's own drop area */
      const zone = pickUploadButton(e.target) ?? pickFileInput(e.target)?.zone ?? null;
      e.preventDefault();
      e.dataTransfer.dropEffect = zone ? "copy" : "none";
      light(zone);
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) light(null);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e) || !e.dataTransfer) return;
      light(null);
      if (e.defaultPrevented) return;
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files);
      if (!files.length) return;
      /* an upload button first (it knows what the file is for), then the file input nearest the pointer */
      const btn = pickUploadButton(e.target);
      if (btn && viaButton(btn, files)) return;
      const hit = pickFileInput(e.target);
      if (hit) give(hit.input, files);
    };
    const end = () => light(null);

    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("dragend", end);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("dragend", end);
    };
  }, []);
  return null;
}
