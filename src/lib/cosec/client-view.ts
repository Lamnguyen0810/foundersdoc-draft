import type { CosecCompany } from "./types";
import type { CosecEmail } from "./emails";

/**
 * 0434: what a client's own login is sent of their file. Pure, so it can be tested.
 *
 * The pages already hide the team's parts from a client; this also keeps them out of what the browser receives,
 * so they cannot be read in the page's code either:
 *   - "to confirm" filings keep their place (the client sees none of them) but lose the team's note;
 *   - the AGM method plans (the constitution review, who was asked) and the sender profile are left out;
 *   - the team's list of the client's addresses (used to sort emails) is left out.
 * Everything the client is meant to see (people, shares, documents, deadlines, invoices, history, requests) stays.
 */
export function forClientView(c: CosecCompany): CosecCompany {
  const d = c.data ?? {};
  const { agmPlans: _plans, senderId: _sender, clientEmails: _emails, ...rest } = d;
  void _plans;
  void _sender;
  void _emails;
  return {
    ...c,
    data: {
      ...rest,
      filings: d.filings?.map((f) => (f.check ? { ...f, note: undefined } : f)),
    },
  };
}

/** 0434: the stored files a client's login may open: their documents, and the attachments of the emails shown to them. */
export function clientFilePaths(c: CosecCompany, shownEmails: Pick<CosecEmail, "attachments">[]): Set<string> {
  const out = new Set<string>();
  for (const doc of c.data.documents ?? []) if (doc.path && !doc.teamOnly) out.add(doc.path);
  for (const e of shownEmails) for (const a of e.attachments ?? []) if (a.path) out.add(a.path);
  return out;
}
