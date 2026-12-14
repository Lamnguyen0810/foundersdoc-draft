import { addRequest, cancelRequest } from "./edit";
import { REQUEST_KINDS } from "./requests";
import type { CosecCompany } from "./types";

/**
 * What a client's own login may change on a file Founders Doc keeps (0383): nothing, except to send a
 * request and to cancel one that is still open. The page sends the whole file, as the team's page does; this
 * reads only what the person meant from it and builds the change again on the server from the file as it is
 * stored, so nothing else the browser sent (a fee, a status, an invoice, another record) is ever kept.
 *
 * Returns the file to save and a line for the team, or null when the change is not one a client may make.
 * Pure.
 */
export function memberChange(current: CosecCompany, incoming: CosecCompany, today: string): { company: CosecCompany; note: string } | null {
  const was = current.data.requests ?? [];
  const now = incoming.data.requests ?? [];
  const sameUpTo = (n: number) => was.slice(0, n).every((r, i) => now[i]?.id === r.id);

  /* one request more than before: a new request */
  if (now.length === was.length + 1 && sameUpTo(was.length)) {
    const r = now[now.length - 1];
    if (!(REQUEST_KINDS as readonly string[]).includes(String(r?.kind ?? ""))) return null;
    try {
      const company = addRequest(current, { kind: String(r?.kind ?? ""), title: String(r?.title ?? "").slice(0, 160), detail: String(r?.detail ?? "").slice(0, 2000) || undefined, opened: today });
      const made = (company.data.requests ?? [])[was.length];
      return { company, note: `${made.id} · ${made.kind}` };
    } catch {
      return null;
    }
  }

  /* the same requests, and exactly one open request now cancelled */
  if (now.length === was.length && sameUpTo(was.length)) {
    const changed = was.filter((r, i) => r.status !== "cancelled" && now[i]?.status === "cancelled");
    if (changed.length !== 1) return null;
    try {
      return { company: cancelRequest(current, changed[0].id, today), note: `${changed[0].id} cancelled by the client` };
    } catch {
      return null;
    }
  }
  return null;
}
