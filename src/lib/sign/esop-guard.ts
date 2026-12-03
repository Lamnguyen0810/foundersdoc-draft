/**
 * 0337 (Lam, 3 Dec 2026): a test send from /admin/sign was matched to real holders, so on completion its
 * certificate was filed on a real holder's row. A certificate matched to an ESOP holder must go to that
 * holder: their email on the dashboard has to be one of its signers, and nothing on it may say "test"
 * or "simulation" (Rachel: tests put X or TEST in the signature block). To test, leave it unmatched.
 * Checked only when a send is made: requests already sent are never touched. Pure, so it can be tested.
 */
export interface GuardDoc {
  title: string;
  esopHolderId: string | null;
  signers: Array<{ name: string; email: string; role: string }>;
}
export interface GuardHolder {
  name: string;
  email: string | null;
}

const TESTY = /\b(test|testing|simulation|dummy|sample)\b/i;

/** The first problem as a sentence for the admin, or null when every matched certificate is safe to send. */
export function esopSendProblem(docs: GuardDoc[], holders: Map<string, GuardHolder> | null): string | null {
  for (const d of docs) {
    if (!d.esopHolderId) continue;
    const people = d.signers.filter((s) => !/^approver$/i.test(s.role));
    const testy = [d.title, ...people.map((s) => s.name)].find((t) => TESTY.test(t));
    if (testy)
      return `“${d.title}” is matched to a real ESOP holder but looks like a test (“${testy.slice(0, 60)}”). A test must not be matched: set its holder to “Not an ESOP certificate” in Documents, then send again.`;
    /* null = the dashboard can't be read here (local tests): the name check above still applies */
    if (!holders) continue;
    const h = holders.get(d.esopHolderId);
    if (!h) return `“${d.title}”: the matched ESOP holder wasn't found. Choose the holder again in Documents.`;
    const own = (h.email ?? "").trim().toLowerCase();
    if (!own) return `${h.name} has no email on the ESOP dashboard, so “${d.title}” can't be checked. Add their email on the dashboard, or leave it unmatched.`;
    if (!people.some((s) => s.email.trim().toLowerCase() === own))
      return `“${d.title}” is matched to ${h.name}, but none of its signers uses ${h.name}'s email on the ESOP dashboard. A matched certificate must go to the holder's own email (otherwise it would be filed on their row). Fix the email in People and order, or set it to “Not an ESOP certificate” for a test.`;
  }
  return null;
}
