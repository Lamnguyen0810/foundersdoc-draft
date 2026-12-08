"use client";

import { useState } from "react";

/** 0347 · 0348: the person's details for an FD Sign link, then on to their signing page. */
export default function FormClient({
  slug,
  heading,
  intro,
  pdf,
  fdName,
  askCompany,
  docTitle,
}: {
  slug: string;
  heading: string;
  intro: string;
  pdf: string;
  fdName: string | null;
  askCompany: boolean;
  docTitle: string;
}) {
  const [company, setCompany] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/sign/form/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company, name, email, website }),
      });
      const j = (await r.json().catch(() => ({}))) as {
        link?: string;
        error?: string;
      };
      if (!r.ok || !j.link)
        throw new Error(j.error || "Something went wrong. Please try again.");
      window.location.assign(j.link);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="fdsign">
      <header className="fs-head">
        <span className="fs-pill">FD SIGN</span>
        <span className="fs-by">Founders Doc</span>
      </header>

      <div className="fs-form-wrap">
        <ol className="fs-steps" aria-label="Steps">
          <li className="on">
            <b>1</b> Your details
          </li>
          <li>
            <b>2</b> Confirm your email
          </li>
          <li>
            <b>3</b> Read &amp; sign
          </li>
        </ol>

        <section className="fs-card fs-form">
          <h1>{heading}</h1>
          <p className="fs-form-intro">{intro}</p>

          <div className="fs-letter">
            <i className="fs-letter-icon" aria-hidden>
              PDF
            </i>
            <div>
              <b>{docTitle}</b>
              <span>
                {fdName ? `Already signed by Founders Doc (${fdName}) · ` : ""}
                <a href={pdf} target="_blank" rel="noopener">
                  Preview the document
                </a>
              </span>
            </div>
          </div>

          <form onSubmit={go} noValidate>
            {askCompany && (
              <label className="fs-field">
                <span>Company name</span>
                <input
                  className="input"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  autoComplete="organization"
                  maxLength={120}
                  required
                  placeholder="e.g. Acme Pte. Ltd."
                />
                <small>Signing for yourself? Enter your own name.</small>
              </label>
            )}
            <label className="fs-field">
              <span>Your full name</span>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                maxLength={120}
                required
              />
              {askCompany && (
                <small>You sign as the Authorised Signatory.</small>
              )}
            </label>
            <label className="fs-field">
              <span>Your email</span>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                maxLength={200}
                required
              />
              <small>
                We&apos;ll send a 6-digit code to confirm it, and the signed
                copy when you&apos;re done.
              </small>
            </label>
            {/* people never see this box; bots fill it in */}
            <input
              className="fs-hp"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              name="website"
            />

            {error && (
              <p className="fs-form-error" role="alert">
                {error}
              </p>
            )}
            <button className="fs-btn primary" disabled={busy}>
              {busy ? "Preparing your document…" : "Continue to sign →"}
            </button>
          </form>
          <p className="fs-legal fs-form-legal">
            You can check every page before you sign, and change your details on
            the document. Signed electronically with FD Sign. See our{" "}
            <a href="/privacy-policy" target="_blank" rel="noopener">
              Privacy Policy
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
