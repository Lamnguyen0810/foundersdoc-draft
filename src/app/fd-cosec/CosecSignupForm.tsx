"use client";

import { useState } from "react";
import { MONTHS, NEEDS, STAGES, checkCosec, cosecEmail, isIncorporated, mailtoHref, type CosecAnswers } from "@/lib/cosec/signup-email";

/** 0421: FD Cosec's "Get started": a few questions, then the email written from them, to administrator@ (cc fd.documents@). */
export default function CosecSignupForm() {
  const [a, setA] = useState<CosecAnswers>({ name: "", role: "", email: "", phone: "", stage: "", company: "", uen: "", fyeMonth: "", needs: [], notes: "" });
  const [errors, setErrors] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const set = (k: keyof CosecAnswers) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setA((x) => ({ ...x, [k]: e.target.value }));
    setReady(false);
  };
  const toggle = (n: string) => {
    setA((x) => ({ ...x, needs: x.needs.includes(n) ? x.needs.filter((y) => y !== n) : [...x.needs, n] }));
    setReady(false);
  };
  const inc = isIncorporated(a.stage);
  const email = cosecEmail(a);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const problems = checkCosec(a);
    setErrors(problems);
    setReady(problems.length === 0);
    if (!problems.length) requestAnimationFrame(() => document.getElementById("cs-su-email")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`To: ${email.to}\nCc: ${email.cc}\nSubject: ${email.subject}\n\n${email.body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <form className="esop-su" onSubmit={submit} noValidate>
        <fieldset>
          <legend>About you</legend>
          <div className="esop-su-grid">
            <label>
              <span>
                Your name <span className="req">*</span>
              </span>
              <input value={a.name} onChange={set("name")} maxLength={80} autoComplete="name" />
            </label>
            <label>
              Your role
              <input value={a.role} onChange={set("role")} maxLength={80} placeholder="e.g. Founder, Director, CFO" />
            </label>
            <label>
              <span>
                Email <span className="req">*</span>
              </span>
              <input type="email" value={a.email} onChange={set("email")} maxLength={120} autoComplete="email" />
            </label>
            <label>
              Phone
              <input type="tel" value={a.phone} onChange={set("phone")} maxLength={40} autoComplete="tel" />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>
            <span>
              Your company <span className="req">*</span>
            </span>
          </legend>
          <div className="esop-su-choices">
            {STAGES.map((s) => (
              <label key={s} className={`esop-su-choice ${a.stage === s ? "on" : ""}`}>
                <input type="radio" name="stage" value={s} checked={a.stage === s} onChange={set("stage")} />
                {s}
              </label>
            ))}
          </div>
          {a.stage && (
            <div className="esop-su-grid">
              <label>
                <span>
                  {inc ? "Company name" : "Name you would like"} <span className="req">*</span>
                </span>
                <input value={a.company} onChange={set("company")} maxLength={120} autoComplete="organization" placeholder={inc ? "e.g. Acme Pte. Ltd." : "e.g. Acme Robotics"} />
              </label>
              {inc && (
                <label>
                  <span>
                    UEN <span className="req">*</span>
                  </span>
                  <input value={a.uen} onChange={set("uen")} maxLength={12} placeholder="e.g. 202512345K" autoCapitalize="characters" />
                </label>
              )}
              {inc && (
                <label>
                  Financial year ends in
                  <select value={a.fyeMonth} onChange={set("fyeMonth")}>
                    <option value="">Not sure</option>
                    {MONTHS.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend>What would you like help with?</legend>
          <div className="esop-su-choices">
            {NEEDS.map((n) => (
              <label key={n} className={`esop-su-choice ${a.needs.includes(n) ? "on" : ""}`}>
                <input type="checkbox" checked={a.needs.includes(n)} onChange={() => toggle(n)} />
                {n}
              </label>
            ))}
          </div>
          <label>
            Anything else we should know?
            <textarea value={a.notes} onChange={set("notes")} maxLength={1000} rows={4} />
          </label>
        </fieldset>

        {errors.length > 0 && (
          <ul className="esop-su-errors" role="alert">
            {errors.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        <button className="btn btn-gold" type="submit">
          Write my email <span aria-hidden="true">→</span>
        </button>
        <p className="tpl-small">Nothing is sent or saved yet. On the next step you send the email yourself.</p>
      </form>

      {ready && (
        <section className="esop-su-email" id="cs-su-email" aria-labelledby="cs-su-email-h">
          <h2 id="cs-su-email-h">Your email is ready</h2>
          <p>Press &ldquo;Open in my email&rdquo; to send it from your own email. If that does not open anything, copy it and send it to the addresses below.</p>
          <dl>
            <div>
              <dt>To</dt>
              <dd>{email.to}</dd>
            </div>
            <div>
              <dt>Cc</dt>
              <dd>{email.cc}</dd>
            </div>
            <div>
              <dt>Subject</dt>
              <dd>{email.subject}</dd>
            </div>
          </dl>
          <pre>{email.body}</pre>
          <div className="esop-su-actions">
            <a className="btn btn-gold" href={mailtoHref(email)}>
              Open in my email <span aria-hidden="true">→</span>
            </a>
            <button className="btn btn-quiet" type="button" onClick={() => void copy()}>
              {copied ? "Copied" : "Copy the email"}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
