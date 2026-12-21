import type { Metadata } from "next";
import AccessForm from "../../esop/access/AccessForm";
import { COSEC_GO } from "@/lib/cosec/access-email";
import Icon, { type IconName } from "../ui/Icon";
import "../../approve/approve.css";
import "../cosec.css";

/**
 * /cosec/access (0383): type your email, get a 6-digit code at that address, type it, and your company's
 * dashboard opens. For people on a client's Cosec dashboard, so they never need a password. The same form as
 * /esop/access. Public: the answer never says who is a client. 0387: ?go=documents (a tile in the access email)
 * opens that page of the dashboard after signing in; only the dashboard's own pages are taken.
 * 0389: the page uses the whole screen. The black panel says what is inside the dashboard, in the dashboard's own
 * look; the form sits beside it (under it on a phone). The website's bar is not shown: this is the dashboard's
 * own front door, and the bar's "signed in as" was for another account.
 */
const INSIDE: ReadonlyArray<readonly [IconName, string, string]> = [
  ["calendar", "Deadlines and filings", "What is due, when it is due and whether it is done."],
  ["users", "People and shares", "Your directors, company secretary and shareholders."],
  ["folder", "Documents and registers", "Your ACRA Business Profile, company documents and statutory registers."],
  ["inbox", "Requests", "Ask us for a change and follow its progress."],
];

export const metadata: Metadata = { title: "Open your company dashboard · Founders Doc", robots: { index: false, follow: false } };

export default async function CosecAccessPage({ searchParams }: { searchParams: Promise<{ email?: string; go?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="cs-in">
      <section className="cs-in-side" aria-label="About the dashboard">
        <a className="cs-fd" href="/" aria-label="Founders Doc website">
          Founders Doc
        </a>
        <div>
          <p className="cs-in-eye">Company secretarial dashboard</p>
          <h2>Your company records, in one secure place.</h2>
          <ul className="cs-in-list">
            {INSIDE.map(([icon, t, d]) => (
              <li key={t}>
                <span className="ic" aria-hidden="true">
                  <Icon name={icon} size={18} />
                </span>
                <b>{t}</b>
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="cs-in-foot">No password to remember. Each time you sign in, a 6-digit code is sent to your email.</p>
      </section>
      <section className="cs-in-form">
        <div className="cs-in-card apv-body">
          <p className="apv-eyebrow">Sign in</p>
          <h1>Open your company dashboard</h1>
          <p>Enter the email address we have for you. We will send a 6-digit code to it; enter the code here and your dashboard opens. No password is needed.</p>
          <AccessForm initial={(sp.email ?? "").slice(0, 200)} api="/api/cosec/access" home="/cosec/access" go={COSEC_GO.includes(sp.go ?? "") ? sp.go : undefined} />
          <p className="apv-small">
            The code goes only to that email address. Need help? Reply to any of our emails, or write to <a href="mailto:fd.legal@foundersdoc.com">fd.legal@foundersdoc.com</a>.
          </p>
          {/* 0421: someone who is not a client yet is sent to FD Cosec's page */}
          <p className="apv-small">
            Not a client yet? <a href="/fd-cosec">See FD Cosec and get started ›</a>
          </p>
        </div>
      </section>
    </main>
  );
}
