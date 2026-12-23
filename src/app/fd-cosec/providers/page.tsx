import type { Metadata } from "next";
import Link from "next/link";
import { SITE, SHARE_IMAGE } from "@/lib/seo";
import { TemplateLd } from "../../templates/parts";
import Icon, { type IconName } from "../../cosec/ui/Icon";
import Showcase from "../../fd-esop/Showcase";
import ProviderSignupForm from "../ProviderSignupForm";
import FdCosecTabs from "../Tabs";
import "../../fd-esop/signup.css";
import "../../fd-esop/fd-esop.css";
import "../fd-cosec.css";

/**
 * /fd-cosec/providers (0428; Rachel, huddle 22 Dec 2026): FD Cosec for company secretarial providers, the other tab of
 * /fd-cosec. What it offers is what the system does today: papers generated from the firm's own precedents (only
 * the case wording changes, lib/cosec/precedents.ts), every client's deadlines from the financial year end, reminder
 * emails sent from the firm's own Microsoft 365 mailbox, rules for the team (lib/onpoint/flows.ts) and payment
 * reminders from an invoice list (lib/onpoint/payments.ts). No prices: agreed with each firm. "Contact Founders Doc"
 * writes the email to administrator@ (cc fd.documents@). Pictures: made-up company and people only.
 */
const TITLE = "Software for Corporate Secretarial Firms | FD Cosec for Providers";
const DESCRIPTION =
  "For company secretarial providers in Singapore: generate your clients' papers in your own format and send AGM, annual return and tax deadline reminders automatically.";
const URL = `${SITE}/fd-cosec/providers`;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  robots: { index: true, follow: true },
  alternates: { canonical: URL },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL, siteName: "Founders Doc", type: "website", images: [SHARE_IMAGE] },
};

const SHOTS = [
  { src: "/fd-cosec/providers-generate.webp", tab: "Generate", alt: "Generate document: pick the client and the paper", caption: "Pick the client and the paper: the company's details are filled in from its records" },
  { src: "/fd-cosec/providers-precedent.webp", tab: "Your format", alt: "AGM papers in the provider's own format, previewed as the Word file", caption: "Your own precedent, filled in for the client. Only the case wording changes" },
  { src: "/fd-cosec/providers-reminders.webp", tab: "Reminders", alt: "Every client's deadlines and the reminders that go out", caption: "Every client's deadlines in one list, with the reminders that go out before each one" },
];

const POINTS: ReadonlyArray<readonly [IconName, string, string]> = [
  ["file", "Papers in your own format", "AGM papers, resolutions and more, from your own precedents."],
  ["calendar", "Every deadline worked out", "AGM, annual return, ECI and Form C-S, from each client's financial year end."],
  ["mail", "Reminders on time", "Emails to your clients before each deadline, from your own mailbox."],
  ["receipt", "Payment reminders", "Follow up unpaid invoices from your invoice list."],
];

const FEATURES: ReadonlyArray<readonly [IconName, string, string]> = [
  ["file", "Papers generated in your format", "Send us your Word precedents. Each paper is filled in from the client's records: company name, UEN, registered office, directors and shareholders."],
  ["check", "Only the case wording changes", "Your layout, fonts, spacing and wording stay as they are. The Word file you download is exactly the one you see on screen."],
  ["calendar", "Every client's deadlines", "AGM, annual return, ECI and Form C-S, worked out from each financial year end, for all your clients in one list. Start from your client list in Excel."],
  ["mail", "Automatic client reminders", "Reminder emails before each deadline, for example 30, 14 and 7 days before, sent from your own Microsoft 365 mailbox so they appear in your Sent items."],
  ["list", "Rules for your team", "When a deadline is close or has passed: email the client, email your team, post to Slack, create a Monday.com task or send it to Zapier."],
  ["receipt", "Payment reminders", "Load your invoice list, for example a Xero export, and send a reminder for any unpaid invoice."],
  ["lock", "Private by design", "ID numbers, residential addresses and dates of birth are never put into generated papers. Your mailbox connects through Microsoft's own sign-in, with no shared password."],
];

const PAPERS = [
  "AGM papers: annual return declaration, directors' resolutions, consent to shorter notice, notice and minutes of the AGM",
  "Appointment and resignation of directors and secretaries",
  "Allotment and transfer of shares",
  "Change of registered office or company name",
  "Notices to registrable controllers and the register of controllers",
];

const NEXT: ReadonlyArray<readonly [IconName, string, string]> = [
  ["mail", "You send us the email", "Your answers are written into an email to Founders Doc. Send it from your own email."],
  ["chat", "We talk through your needs", "We look at the papers you prepare most often and agree the price with you."],
  ["file", "We set up your precedents", "You send us your Word precedents and client list. We set up your templates and deadlines."],
  ["check", "You start generating", "Generate papers in a few clicks, and let the reminders go out on time."],
];

const STEPS = [
  { t: "Tell us about your firm", d: "Answer a few short questions. Your answers become an email to Founders Doc, ready to send." },
  { t: "We set up your precedents", d: "Send us your Word precedents and your client list. We set up your templates and every client's deadlines." },
  { t: "Generate and remind", d: "Prepare papers in a few clicks, and let the deadline and payment reminders go out on time." },
];

const FAQS = [
  { q: "What is FD Cosec for providers?", a: "A service from Founders Doc for firms that provide company secretarial services: your clients' papers generated in your own format, every filing deadline worked out, and reminders sent to your clients on time." },
  { q: "Who is it for?", a: "Corporate secretarial firms and company secretaries in Singapore who prepare papers and track deadlines for many companies." },
  { q: "Will the papers look like ours?", a: "Yes. Each template is made from your own precedent, and only the details for each case change: the company, its officers and shareholders, dates and amounts. The layout, fonts and wording stay as they are. Your Word originals give the closest match." },
  { q: "Which papers can it prepare?", a: "The common ones: AGM papers, appointments and resignations of directors and secretaries, allotments and transfers of shares, changes of registered office or name, and notices to registrable controllers. Each is set up from your precedents." },
  { q: "Can we edit a paper before it is signed?", a: "Yes. Every paper is a Word file, so you can review and change it before it goes for signing." },
  { q: "How are the reminders sent?", a: "From your own Microsoft 365 mailbox, once you approve it through Microsoft's own sign-in. The emails appear in your Sent items, and your clients reply to you. Work or school accounts only." },
  { q: "Which deadlines are tracked?", a: "The AGM (within 6 months of the financial year end), the annual return (within 7 months), the estimated chargeable income (within 3 months) and Form C-S / C (30 November of the Year of Assessment)." },
  { q: "What happens to ID numbers and addresses?", a: "They are never put into generated papers. Lines for ID numbers, residential addresses and dates of birth are left blank, to be completed by hand." },
  { q: "How much does it cost?", a: "We agree the price with each firm, based on how many companies you look after and the papers you need. Contact Founders Doc to talk it through." },
];

export default function FdCosecProvidersPage() {
  const crumbs = [
    { name: "Home", href: "/" },
    { name: "FD Cosec", href: "/fd-cosec" },
    { name: "For cosec providers", href: "/fd-cosec/providers" },
  ];
  return (
    <main className="fe">
      <TemplateLd crumbs={crumbs} faqs={FAQS} page={{ url: URL, name: TITLE, description: DESCRIPTION }} />

      <section className="fe-hero">
        <div className="fe-side">
          <div>
            <FdCosecTabs on="providers" />
            <p className="fe-eye">FD Cosec · For cosec providers</p>
            <h1>Your papers prepared. Your reminders sent.</h1>
            <p className="fe-lead">For firms that provide company secretarial services: generate your clients&apos; papers in your own format, and let every deadline reminder go out on time.</p>
            <ul className="fe-list">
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
            <div className="fe-actions">
              <a className="fe-btn gold" href="#get-started">
                Contact Founders Doc to get started <span aria-hidden="true">→</span>
              </a>
              <a className="fe-btn ghost" href="#papers">
                See the papers
              </a>
            </div>
          </div>
          <p className="fe-foot">
            Looking for a company secretary for your own company?{" "}
            <Link href="/fd-cosec" className="fe-link">
              FD Cosec for companies ›
            </Link>
          </p>
        </div>
        <div className="fe-main" id="how-it-looks">
          <Showcase shots={SHOTS} address="foundersdoc.com/cosec" />
        </div>
      </section>

      <div className="fe-wrap">
        <section className="fe-sec" aria-labelledby="fp-features">
          <p className="fe-kick">What you get</p>
          <h2 id="fp-features">Less retyping, no missed deadlines</h2>
          <ul className="fe-grid">
            {FEATURES.map(([icon, t, d]) => (
              <li key={t}>
                <span className="ic" aria-hidden="true">
                  <Icon name={icon} size={18} />
                </span>
                <b>{t}</b>
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="fe-sec" id="papers" aria-labelledby="fp-papers">
          <p className="fe-kick">The papers</p>
          <h2 id="fp-papers">The papers you prepare every year</h2>
          <p className="fe-sub">Set up from your own precedents, and filled in from each client&apos;s records.</p>
          <ol className="fe-steps">
            {PAPERS.map((p, n) => (
              <li key={p}>
                <span className="n" aria-hidden="true">
                  {n + 1}
                </span>
                <b>{p}</b>
              </li>
            ))}
          </ol>
        </section>

        <section className="fe-sec" aria-labelledby="fp-steps">
          <p className="fe-kick">Getting started</p>
          <h2 id="fp-steps">Up and running in three steps</h2>
          <ol className="fe-steps">
            {STEPS.map((s, n) => (
              <li key={s.t}>
                <span className="n" aria-hidden="true">
                  {n + 1}
                </span>
                <b>{s.t}</b>
                <span>{s.d}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="fe-start" id="get-started" aria-labelledby="fp-signup">
        <div className="fe-side">
          <div>
            <p className="fe-eye">Get started</p>
            <h2>Tell us about your firm.</h2>
            <p className="fe-lead">A few short questions about your firm and what you would like to do. We turn your answers into an email for you to send us. Here is what happens next.</p>
            <ol className="fe-list">
              {NEXT.map(([icon, t, d]) => (
                <li key={t}>
                  <span className="ic" aria-hidden="true">
                    <Icon name={icon} size={18} />
                  </span>
                  <b>{t}</b>
                  <span>{d}</span>
                </li>
              ))}
            </ol>
          </div>
          <p className="fe-foot">
            Looking for a company secretary for your own company?{" "}
            <Link href="/fd-cosec" className="fe-link">
              FD Cosec for companies ›
            </Link>
          </p>
        </div>
        <div className="fe-main">
          <div className="fe-card">
            <p className="fe-card-eye">Contact Founders Doc</p>
            <h3 id="fp-signup">FD Cosec for providers</h3>
            <ProviderSignupForm />
          </div>
        </div>
      </section>

      <div className="fe-wrap">
        <section className="fe-sec" aria-labelledby="fp-faq">
          <p className="fe-kick">FAQ</p>
          <h2 id="fp-faq">Common questions</h2>
          <div className="fe-faqs">
            {FAQS.map((f, n) => (
              <details key={f.q} open={n === 0}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="fe-band" aria-label="Get started">
          <h2>Ready to prepare papers in your own format?</h2>
          <p>For company secretarial providers in Singapore.</p>
          <a className="fe-btn gold" href="#get-started">
            Contact Founders Doc to get started <span aria-hidden="true">→</span>
          </a>
        </section>
        <p className="fe-also">
          Also from Founders Doc: <Link href="/fd-cosec">FD Cosec for companies</Link> · <Link href="/fd-esop">FD ESOP</Link> · <Link href="/e-signature">FD Sign</Link> · <a href="/fd-menu">FD Menu</a>
        </p>
        <p className="fe-disc">
          This page is general information, not legal advice. For advice on a company, <a href="/fd-consult">talk to a Founders Doc lawyer</a>.
        </p>
      </div>
    </main>
  );
}
