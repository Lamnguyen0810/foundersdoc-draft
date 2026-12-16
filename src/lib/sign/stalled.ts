/**
 * One line of the daily "FD Sign · waiting more than 2 days" Slack summary (0396). Pure.
 *
 * Rachel, 16 Dec 2026: "it doesnt talk about which envelope… I dont know who hasn't signed".
 * Founders Doc's own requests now show the document's title and the signer's name, so the team
 * can follow up at a glance. A customer's own request still shows only the sender and the
 * signer's place (their documents are theirs). Never an email address, link token or code.
 */

export type StalledLine = {
  site: string;
  envelopeId: string;
  /** null: a request Founders Doc sent itself. */
  ownerEmail: string | null;
  ownerName: string | null;
  title: string;
  signerName: string;
  position: number;
  signers: number;
  viewed: boolean;
  days: number;
  /** "B8-T2" for an ESOP certificate. */
  esopRef?: string;
};

/** Slack reads <, > and | in link text as markup, and & as an entity. */
const slackSafe = (s: string, max: number) => {
  const t = s.replace(/\s*\|\s*/g, " – ").replace(/[<>]/g, " ").replace(/&/g, "and").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

export function stalledLine(x: StalledLine): string {
  const where = x.viewed ? "opened, not signed" : "not opened";
  const of = x.signers > 1 ? `signer ${x.position} of ${x.signers}` : "the signer";
  if (x.ownerEmail) {
    const whose = `${slackSafe(x.ownerName || x.ownerEmail.split("@")[0], 80)}'s request`;
    return `• ${whose} · ${of} · ${where} · ${x.days} days`;
  }
  const title = slackSafe(x.title, 90) || (x.esopRef ? `ESOP ${x.esopRef} certificate` : "Founders Doc request");
  const who = slackSafe(x.signerName, 80) || "the signer";
  const place = x.signers > 1 ? ` (signer ${x.position} of ${x.signers})` : "";
  return `• <${x.site}/fd-sign/d/${x.envelopeId}|${title}> · ${who}${place} · ${where} · ${x.days} days`;
}
