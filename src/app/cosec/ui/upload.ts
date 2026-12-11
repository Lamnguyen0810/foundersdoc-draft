import { createBrowserClient } from "@supabase/ssr";

/**
 * Putting a file in the dashboard's private storage, from the browser (0374).
 * Files go straight to storage (not through our own server), so a large PDF
 * is not cut off. The database lets only a Founders Doc admin upload. With no
 * database (local preview) the file is kept in memory so the page can be tried.
 */

export type Storage = { url: string; key: string } | null;

export function uploader(storage: Storage) {
  const bucket = storage ? createBrowserClient(storage.url, storage.key).storage.from("cosec-files") : null;
  return async (path: string, blob: Blob, type: string): Promise<boolean> => {
    if (bucket) return !(await bucket.upload(path, blob, { contentType: type, upsert: false })).error;
    return (await fetch(`/api/cosec/files?path=${encodeURIComponent(path)}`, { method: "PUT", headers: { "content-type": type }, body: blob })).ok;
  };
}

export const fileHref = (path: string) => `/api/cosec/files?path=${encodeURIComponent(path)}`;
