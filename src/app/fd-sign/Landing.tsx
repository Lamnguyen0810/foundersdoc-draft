import Link from "next/link";
import Icon, { type IconName } from "../cosec/ui/Icon";
import { ENVELOPE_TEXT, FREE_SIGN } from "@/lib/billing/sign-plans";
import "./landing.css";

/**
 * 0402 (Rachel, 16 Dec 2026: "Can the link be fd sign … the page doesn't look very good"): foundersdoc.com/fd-sign
 * for someone who is not signed in. The same front door as the Cosec dashboard (/cosec/access): a black panel that
 * says what FD Sign does, and a card beside it (under it on a phone) with the price and the way in. Signed in, the
 * same address opens My documents, as before. Everything here is true today: WhatsApp / SMS codes are not promised.
 */
const POINTS: ReadonlyArray<readonly [IconName, string, string]> = [
  ["send", "Upload, add signers, send", "PDF or Word, up to 10 MB. Choose who signs first and who just gets a copy."],
  ["user", "Signers need no account", "Each person gets a private link and confirms a 6-digit code, on phone or computer."],
  ["users", "Order and copies", "Choose who signs first; the next person is emailed as soon as the one before has signed."],
  ["file", "Signed PDF with an audit trail", "Who signed, when, from which browser, and the document's fingerprint."],
];

function Points({ className }: { className: string }) {
  return (
    <ul className={className}>
      {POINTS.map(([icon, t, d]) => (
        <li key={t}>
          <span className="ic" aria-hidden="true">
            <Icon name={icon} size={18} />
          </span>
          <b>{t}</b>
          <span>{d}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * 0402 (Rachel, 16 Dec 2026): the price tiers, drawn as cards. Only Basic is on sale; the others are marked
 * "Coming soon" (her words) and carry the prices she gave. Signing notifications has no price yet, so none is shown.
 */
const TIERS: ReadonlyArray<{ name: string; price: string | null; per: string; soon: boolean; icon: IconName; points: string[] }> = [
  { name: "Basic", price: "S$1.80", per: "per envelope", soon: false, icon: "pen", points: ["Upload, add signers, send", "Signers need no account", "Signed PDF with an audit trail", "First week free, up to 10 requests"] },
  { name: "Signing-ready", price: "S$2.80", per: "per envelope", soon: true, icon: "sparkle", points: ["Everything in Basic", "FD AI checks the document is ready to sign: blanks, placeholders, tracked changes, missing schedules"] },
  { name: "Signing notifications", price: null, per: "", soon: true, icon: "mail", points: ["Everything in Basic", "Updates as each person signs, and who is still to sign"] },
  { name: "Concierge", price: "S$80", per: "per envelope", soon: true, icon: "users", points: ["Our team helps you manage the whole signing process, from sending to the last signature"] },
];

function Tiers() {
  return (
    <section className="fdl-tiers" id="pricing" aria-labelledby="fdl-tiers-h">
      <div className="fdl-tiers-in">
        <p className="fdl-kick">Pricing</p>
        <h2 id="fdl-tiers-h">Pay per envelope. No monthly fee.</h2>
        <p className="fdl-tiers-sub">One envelope is one document sent for signing. Envelopes never expire.</p>
        <div className="fdl-tier-grid">
          {TIERS.map((t) => (
            <article key={t.name} className={`fdl-tier${t.soon ? " soon" : " now"}`}>
              <div className="fdl-tier-head">
                <span className="ic" aria-hidden="true">
                  <Icon name={t.icon} size={18} />
                </span>
                <span className={`fdl-badge${t.soon ? "" : " live"}`}>{t.soon ? "Coming soon" : "Available now"}</span>
              </div>
              <h3>{t.name}</h3>
              <div className="fdl-tier-price">
                {t.price ? (
                  <>
                    <strong>{t.price}</strong>
                    <span>{t.per}</span>
                  </>
                ) : (
                  <span className="tba">Price to be announced</span>
                )}
              </div>
              <ul>
                {t.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              {!t.soon && (
                <a className="fdl-btn fdl-tier-btn" href="/signup?from=fdsign">
                  Create an account <span aria-hidden="true">→</span>
                </a>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <>
    <main className="fdl">
      <section className="fdl-side" aria-label="About FD Sign">
        <a className="fdl-fd" href="/" aria-label="Founders Doc website">
          Founders Doc
        </a>
        <div>
          <p className="fdl-eye">FD Sign · e-signature</p>
          <h2>Get documents signed online, in minutes.</h2>
          <Points className="fdl-list" />
        </div>
        <p className="fdl-foot">By Founders Doc, Singapore. A lawyer is one click away if you need the contract written or checked.</p>
      </section>

      <section className="fdl-main">
        <div className="fdl-card">
          <p className="fdl-kick">FD Sign</p>
          <h1>Send a document for signing</h1>
          <p className="fdl-lead">Upload a contract, add who signs and in what order, and send. Everyone gets the signed copy.</p>

          <div className="fdl-price" aria-label="Price">
            <div className="fdl-price-top">
              <strong>{ENVELOPE_TEXT.replace(" per envelope", "")}</strong>
              <span>per envelope</span>
            </div>
            <ul>
              <li>First week free, up to {FREE_SIGN} requests</li>
              <li>No monthly fee; buy envelopes when you need them</li>
              <li>Envelopes never expire · any number of signers</li>
            </ul>
          </div>

          <a className="fdl-btn" href="/signup?from=fdsign">
            Create an account <span aria-hidden="true">→</span>
          </a>
          <a className="fdl-btn2" href="/login?next=%2Ffd-sign">
            I have an account: sign in
          </a>

          <Points className="fdl-list fdl-list-phone" />

          <nav className="fdl-links" aria-label="More about FD Sign">
            <Link href="/e-signature/how-to-sign-a-pdf-online">How it works ›</Link>
            <Link href="/e-signature/is-e-signature-legal-in-singapore">Is e-signature legal in Singapore? ›</Link>
            <a href="#pricing">See all pricing ›</a>
          </nav>
          <p className="fdl-small">
            Questions? Write to <a href="mailto:administrator@foundersdoc.com">administrator@foundersdoc.com</a>.
          </p>
        </div>
      </section>
    </main>
    <Tiers />
    </>
  );
}
