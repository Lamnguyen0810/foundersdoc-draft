"use client";

import { useState } from "react";
import {
  HELP_WITH,
  HOLDER_COUNTS,
  PLAN_STAGES,
  checkSignup,
  mailtoHref,
  signupEmail,
  type SignupAnswers,
} from "@/lib/esop/signup-email";

/** 0418: the questions, then the email written from them, ready to send to administrator@ (cc fd.documents@). */
export default function SignupForm() {
  const [a, setA] = useState<SignupAnswers>({
    name: "",
    role: "",
    email: "",
    phone: "",
    company: "",
    uen: "",
    country: "Singapore",
    stage: "",
    holders: "",
    help: [],
    notes: "",
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const set =
    (k: keyof SignupAnswers) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => {
      setA((x) => ({ ...x, [k]: e.target.value }));
      setReady(false);
    };
  const toggle = (h: string) => {
    setA((x) => ({
      ...x,
      help: x.help.includes(h) ? x.help.filter((y) => y !== h) : [...x.help, h],
    }));
    setReady(false);
  };
  const email = signupEmail(a);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const problems = checkSignup(a);
    setErrors(problems);
    setReady(problems.length === 0);
    if (!problems.length)
      requestAnimationFrame(() =>
        document
          .getElementById("esop-su-email")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
  }

  async function copy() {
    const text = `To: ${email.to}\nCc: ${email.cc}\nSubject: ${email.subject}\n\n${email.body}`;
    try {
      await navigator.clipboard.writeText(text);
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
              <input
                value={a.name}
                onChange={set("name")}
                maxLength={80}
                autoComplete="name"
                required
              />
            </label>
            <label>
              Your role
              <input
                value={a.role}
                onChange={set("role")}
                maxLength={80}
                placeholder="e.g. Founder, CFO, HR"
              />
            </label>
            <label>
              <span>
                Email <span className="req">*</span>
              </span>
              <input
                type="email"
                value={a.email}
                onChange={set("email")}
                maxLength={120}
                autoComplete="email"
                required
              />
            </label>
            <label>
              Phone
              <input
                type="tel"
                value={a.phone}
                onChange={set("phone")}
                maxLength={40}
                autoComplete="tel"
              />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Your company</legend>
          <div className="esop-su-grid">
            <label>
              <span>
                Company name <span className="req">*</span>
              </span>
              <input
                value={a.company}
                onChange={set("company")}
                maxLength={120}
                autoComplete="organization"
                placeholder="e.g. Acme Pte. Ltd."
                required
              />
            </label>
            <label>
              UEN (if Singapore)
              <input value={a.uen} onChange={set("uen")} maxLength={30} />
            </label>
            <label>
              Country of incorporation
              <input
                value={a.country}
                onChange={set("country")}
                maxLength={60}
              />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>
            <span>
              Your ESOP <span className="req">*</span>
            </span>
          </legend>
          <div className="esop-su-choices">
            {PLAN_STAGES.map((s) => (
              <label
                key={s}
                className={`esop-su-choice ${a.stage === s ? "on" : ""}`}
              >
                <input
                  type="radio"
                  name="stage"
                  value={s}
                  checked={a.stage === s}
                  onChange={set("stage")}
                />
                {s}
              </label>
            ))}
          </div>
          <label className="esop-su-select">
            About how many option holders?
            <select value={a.holders} onChange={set("holders")}>
              <option value="">Choose</option>
              {HOLDER_COUNTS.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
        </fieldset>

        <fieldset>
          <legend>What would you like help with?</legend>
          <div className="esop-su-choices">
            {HELP_WITH.map((h) => (
              <label
                key={h}
                className={`esop-su-choice ${a.help.includes(h) ? "on" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={a.help.includes(h)}
                  onChange={() => toggle(h)}
                />
                {h}
              </label>
            ))}
          </div>
          <label>
            Anything else we should know?
            <textarea
              value={a.notes}
              onChange={set("notes")}
              maxLength={1000}
              rows={4}
            />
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
        <p className="tpl-small">
          Nothing is sent or saved yet. On the next step you send the email
          yourself.
        </p>
      </form>

      {ready && (
        <section
          className="esop-su-email"
          id="esop-su-email"
          aria-labelledby="esop-su-email-h"
        >
          <h2 id="esop-su-email-h">Your email is ready</h2>
          <p>
            Press &ldquo;Open in my email&rdquo; to send it from your own email.
            If that does not open anything, copy it and send it to the addresses
            below.
          </p>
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
            <button
              className="btn btn-quiet"
              type="button"
              onClick={() => void copy()}
            >
              {copied ? "Copied" : "Copy the email"}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
