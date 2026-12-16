"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 0347 · 0348 · 0349 · 0350: the person's details for an FD Sign link, then on to their signing page.
 * 0350 (Rachel: "Founders Doc | Letter of Engagement", "nice wording like thank you for engaging us",
 * "the page looks a bit bare"): the sender's name and logo on top, a welcome, the document with its pages
 * and who has signed it, the three steps, then the details. Signing for themselves or a company (name,
 * UEN, their ACRA BizFile if they like). A form sent within 1.5 seconds of opening is a bot (instead of
 * a hidden box, which phones' autofill filled in).
 * 0352 (Rachel: "capital C"): "A Company".
 */
export default function FormClient({
  slug,
  heading,
  intro,
  pdf,
  note,
  from,
  fromFd,
  contact,
  pages,
  askCompany,
  docTitle,
  gate: gateAtStart = false,
  openedCookie,
  openedHours = 12,
  known = null,
}: {
  slug: string;
  heading: string;
  intro: string;
  pdf: string;
  note: string | null;
  from: string;
  fromFd: boolean;
  contact: string | null;
  pages: number | null;
  askCompany: boolean;
  docTitle: string;
  /** 0382: this link asks who they are before the document can be viewed, and this browser has not said yet */
  gate?: boolean;
  /** 0397: remembered in this browser, so "opened" is posted at most once in 12 hours, not on every visit */
  openedCookie?: string;
  openedHours?: number;
  /** 0397: the name and email this device gave before: filled in, with "Not you?" */
  known?: { name: string; email: string } | null;
}) {
  const [company, setCompany] = useState("");
  const [name, setName] = useState(known?.name ?? "");
  const [email, setEmail] = useState(known?.email ?? "");
  const [signingFor, setSigningFor] = useState<"company" | "self">("company");
  const [uen, setUen] = useState("");
  const [support, setSupport] = useState<File | null>(null);
  const [opened] = useState(() => Date.now());
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gate, setGate] = useState(gateAtStart);

  /* 0397: this browser has now opened the link: the server skips the "someone opened" line next time */
  useEffect(() => {
    if (!openedCookie) return;
    try {
      document.cookie = `${openedCookie}=1; Max-Age=${openedHours * 3_600}; Path=/sign/form; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    } catch {
      /* cookies off: every visit is posted, as before */
    }
  }, [openedCookie, openedHours]);

  /* 0397: "Not you?": this device forgets the name and email, and the page asks again */
  async function notMe() {
    if (busy) return;
    setBusy(true);
    await fetch(`/api/sign/form/${encodeURIComponent(slug)}/view`, { method: "DELETE" }).catch(() => null);
    window.location.reload();
  }

  /* 0382: who they are, before the document. The name and email stay filled in for the details below. */
  async function say(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/sign/form/${encodeURIComponent(slug)}/view`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, ms: Date.now() - opened, madeFor: new URLSearchParams(window.location.search).get("for") }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!r.ok || !j.ok) throw new Error(j.error || "Something went wrong. Please try again.");
      setGate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.set(
        "data",
        JSON.stringify({
          company,
          name,
          email,
          signingFor,
          uen,
          ms: Date.now() - opened,
        }),
      );
      if (support && askCompany && signingFor === "company")
        body.set("support", support, support.name);
      const r = await fetch(`/api/sign/form/${encodeURIComponent(slug)}`, {
        method: "POST",
        body,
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

  const steps: Array<[string, string]> = [
    ["Your details", "Who is signing, and for whom"],
    ["Confirm your email", "We email you a 6-digit code"],
    ["Read & sign", "Check every page, then sign"],
  ];

  return (
    <main className="fdsign fs-lk-page">
      <header className="fs-lk-head">
        {fromFd ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small static logo, no resizing needed
          <img
            src="/brand/founders-doc-logo.png"
            alt="Founders Doc"
            width={128}
            height={32}
          />
        ) : (
          <b className="fs-lk-from">{from}</b>
        )}
        <span className="fs-lk-secure">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          Secure signing by FD Sign
        </span>
      </header>

      <div className="fs-lk-wrap">
        <section className="fs-lk-hero">
          <p className="fs-lk-eyebrow">{from}</p>
          <h1>{heading}</h1>
          <p className="fs-lk-intro">{intro}</p>
        </section>

        <section className="fs-card fs-lk-card">
          <div className="fs-lk-doc">
            <i className="fs-letter-icon" aria-hidden>
              PDF
            </i>
            <div className="fs-lk-doc-t">
              <b>{docTitle}</b>
              <span>
                {pages ? `${pages} pages` : "PDF"}
                {note && (
                  <>
                    {" · "}
                    <em className="fs-lk-ok">✓ {note}</em>
                  </>
                )}
              </span>
            </div>
            {!gate && (
              <a
                className="fs-btn fs-lk-prev"
                href={pdf}
                target="_blank"
                rel="noopener"
              >
                Preview
              </a>
            )}
          </div>

          {gate && (
            <>
              <h2 className="fs-lk-h2">Before you view the document</h2>
              <p className="fs-lk-gate">
                Please enter your name and email. {from} uses them to know who has viewed this document, and they are filled in for you if you go on to sign. This browser will remember them, so you will not be asked again on this device.
              </p>
              <form onSubmit={say} noValidate>
                <label className="fs-field">
                  <span>Your full name</span>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} required />
                </label>
                <label className="fs-field">
                  <span>Your email</span>
                  <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={200} required />
                </label>
                {error && (
                  <p className="fs-form-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="fs-btn primary fs-lk-go" disabled={busy}>
                  {busy ? "One moment…" : "View the document →"}
                </button>
              </form>
              <p className="fs-legal fs-form-legal">
                See our{" "}
                <a href="/privacy-policy" target="_blank" rel="noopener">
                  Privacy Policy
                </a>
                .
              </p>
            </>
          )}

          {!gate && known && (
            <p className="fs-lk-gate">
              Viewing as <b>{known.name}</b> ({known.email}).{" "}
              <button type="button" className="fs-lk-notme" onClick={notMe} disabled={busy}>
                Not you?
              </button>
            </p>
          )}

          {!gate && (
            <>
            <ol className="fs-lk-steps" aria-label="Steps">
              {steps.map(([t, d], i) => (
                <li key={t} className={i === 0 ? "on" : ""}>
                  <b>{i + 1}</b>
                  <span>
                    {t}
                    <small>{d}</small>
                  </span>
                </li>
              ))}
            </ol>

            <h2 className="fs-lk-h2">Your details</h2>
            <form onSubmit={go} noValidate>
              {askCompany && (
                <div className="fs-field">
                  <span>You are signing for</span>
                  <div
                    className="fs-for"
                    role="radiogroup"
                    aria-label="You are signing for"
                  >
                    {(
                      [
                        ["company", "A Company"],
                        ["self", "Myself"],
                      ] as const
                    ).map(([k, t]) => (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={signingFor === k}
                        className={signingFor === k ? "on" : ""}
                        onClick={() => setSigningFor(k)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {askCompany && signingFor === "company" && (
                <>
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
                  </label>
                  <div className="fs-two">
                    <label className="fs-field">
                      <span>
                        UEN <em className="fs-opt">optional</em>
                      </span>
                      <input
                        className="input"
                        value={uen}
                        onChange={(e) => setUen(e.target.value)}
                        autoComplete="off"
                        maxLength={12}
                        placeholder="e.g. 202107342D"
                      />
                    </label>
                    <div className="fs-field">
                      <span>
                        ACRA BizFile <em className="fs-opt">optional</em>
                      </span>
                      <input
                        ref={fileRef}
                        type="file"
                        accept="application/pdf,.pdf,image/jpeg,image/png"
                        hidden
                        onChange={(e) => setSupport(e.target.files?.[0] ?? null)}
                      />
                      {support ? (
                        <div className="fs-upl">
                          <b>{support.name}</b>
                          <button
                            type="button"
                            className="fs-btn"
                            onClick={() => {
                              setSupport(null);
                              if (fileRef.current) fileRef.current.value = "";
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="fs-btn fs-upl-btn"
                          onClick={() => fileRef.current?.click()}
                        >
                          Upload PDF or photo
                        </button>
                      )}
                    </div>
                  </div>
                  {support && (
                    <small className="fs-lk-note">
                      Your BizFile is attached after the document, so it&apos;s
                      kept with your signed copy.
                    </small>
                  )}
                </>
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
                {askCompany && signingFor === "company" && (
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
                  We&apos;ll send a 6-digit code to confirm it, and your signed
                  copy when you&apos;re done.
                </small>
              </label>

              {error && (
                <p className="fs-form-error" role="alert">
                  {error}
                </p>
              )}
              <button className="fs-btn primary fs-lk-go" disabled={busy}>
                {busy ? "Preparing your document…" : "Continue to sign →"}
              </button>
            </form>
            <p className="fs-legal fs-form-legal">
              You can check every page before you sign, and change your details on
              the document. See our{" "}
              <a href="/privacy-policy" target="_blank" rel="noopener">
                Privacy Policy
              </a>
              .
            </p>
            </>
          )}
        </section>

        <p className="fs-lk-foot">
          Electronic signatures are recognised in Singapore under the Electronic
          Transactions Act 2010.
          {contact && (
            <>
              {" "}
              Questions? <a href={`mailto:${contact}`}>{contact}</a>
            </>
          )}
        </p>
      </div>
    </main>
  );
}
