import type { Metadata } from "next";
import Link from "next/link";
import { SITE, SHARE_IMAGE } from "@/lib/seo";
import { TemplateLd } from "../templates/parts";
import Icon, { type IconName } from "../cosec/ui/Icon";
import Showcase from "../fd-esop/Showcase";
import DeadlineTry from "./DeadlineTry";
import CosecSignupForm from "./CosecSignupForm";
import FdCosecTabs from "./Tabs";
import "../fd-esop/signup.css";
import "../fd-esop/fd-esop.css";
import "./fd-cosec.css";

/**
 * /fd-cosec (0421; Rachel, 21 Dec 2026): FD Cosec's public landing page, in the same design as /fd-esop (which she
 * liked): the dashboard's screens to click through (made-up company and people), a filing-deadline calculator that
 * uses the dashboard's own rules, the prices from FD Menu, the FAQ, and "Contact Founders Doc" on the same page
 * (#get-started) writing the email to administrator@ (cc fd.documents@). Clients sign in at /fd-cosec/clients-access (the same page as /cosec/access).
 * 0428: tabs at the top for the other side, FD Cosec for providers (/fd-cosec/providers).
 */
const TITLE = "Company Secretary Services Singapore | FD Cosec | Founders Doc";
const DESCRIPTION =
  "Corporate secretarial services for Singapore companies, with a dashboard for every filing deadline, officer, shareholder and document. Contact Founders Doc to get started.";
const URL = `${SITE}/fd-cosec`;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  robots: { index: true, follow: true },
  alternates: { canonical: URL },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL, siteName: "Founders Doc", type: "website", images: [SHARE_IMAGE] },
};

const SHOTS = [
  { src: "/fd-cosec/overview.webp", tab: "Overview", alt: "FD Cosec dashboard overview: what needs attention and the year's filings", caption: "What needs your attention, this year's filings and the next deadline at a glance" },
  { src: "/fd-cosec/deadlines.webp", tab: "Deadlines", alt: "Deadlines and filings, worked out from the financial year end", caption: "Every filing deadline, worked out from your financial year end" },
  { src: "/fd-cosec/people.webp", tab: "People and shares", alt: "Officers and shareholders with quick checks", caption: "Officers and shareholders as on the register, with quick checks" },
  { src: "/fd-cosec/documents.webp", tab: "Documents", alt: "Company documents in folders", caption: "Bizfile, AGM papers, financial statements and tax, in folders" },
  { src: "/fd-cosec/requests.webp", tab: "Requests", alt: "Requests for changes and where each one stands", caption: "Ask for a change and follow it from received to completed" },
];

const POINTS: ReadonlyArray<readonly [IconName, string, string]> = [
  ["calendar", "Deadlines and filings", "What is due, when it is due and whether it is done."],
  ["users", "People and shares", "Your directors, company secretary and shareholders."],
  ["folder", "Documents and registers", "Your ACRA Business Profile, company documents and statutory registers."],
  ["inbox", "Requests", "Ask us for a change and follow its progress."],
];

const FEATURES: ReadonlyArray<readonly [IconName, string, string]> = [
  ["calendar", "Every filing deadline", "AGM, annual return, ECI and Form C-S / C, worked out from your financial year end, with what is done and what is next."],
  ["users", "Officers and shareholders", "As on the register, with quick checks such as at least one director and a company secretary appointed."],
  ["book", "Statutory registers", "Registers of members, registrable controllers and nominee directors and shareholders, kept in one place."],
  ["folder", "Company documents", "Bizfile, resolutions, AGM papers, financial statements and tax, with earlier versions kept under the latest."],
  ["inbox", "Requests", "Ask for a change, such as appointing a director or transferring shares, and see where it stands."],
  ["receipt", "Billing and history", "Our invoices and what is paid, and every step on your file, with dates."],
  ["lock", "Secure by design", "Only the people you add can open your dashboard. Files open through short-lived links, and identity documents are kept locked."],
];

const PRICES: ReadonlyArray<{ name: string; price: string; per?: string; items: string[] }> = [
  { name: "Annual retainer · Essential", price: "S$980", per: "a year", items: ["Preparation of AGM filings", "Holding of the AGM", "Preparation and filing of the annual return"] },
  { name: "Incorporation · Basic", price: "S$1,280", per: "one-off", items: ["Company name search and reservation", "Model Constitution, first directors' resolutions, share certificates", "1 local shareholder and 1 local director; others from S$80 each"] },
  { name: "Changes during the year", price: "From S$150", items: ["Appoint or remove a director, change of name or address: from S$150", "Allotment or transfer of shares: from S$360", "ACRA late filings and penalties: from S$500"] },
];

const NEXT: ReadonlyArray<readonly [IconName, string, string]> = [
  ["mail", "You send us the email", "Your answers are written into an email to Founders Doc. Send it from your own email."],
  ["chat", "We get back to you", "Founders Doc replies to talk through what you need and confirm the price."],
  ["building", "We set things up", "We incorporate your company, or take over from your current secretary, and load your records."],
  ["home", "Your dashboard opens", "Sign in with a 6-digit code sent to your email. No password needed."],
];

const STEPS = [
  { t: "Tell us about your company", d: "Answer a few short questions. Your answers become an email to Founders Doc, ready to send." },
  { t: "We set things up", d: "Incorporation, or a handover from your current secretary, with your registers and documents loaded." },
  { t: "Stay on top of it", d: "Your deadlines, officers, documents and requests in one place, kept up to date by Founders Doc." },
];

const FAQS = [
  { q: "What is FD Cosec?", a: "Corporate secretarial services for Singapore companies from Founders Doc, delivered in collaboration with licensed corporate secretarial partners, together with an online dashboard for your company's deadlines, officers, shareholders and documents." },
  { q: "Who is it for?", a: "Singapore private companies: new companies we incorporate for you, and existing companies that want us to look after their company secretarial work." },
  { q: "How do we get started?", a: "Press \"Contact Founders Doc to get started\" on this page and answer a few short questions. We turn your answers into an email for you to send us, and Founders Doc gets back to you." },
  { q: "How much does it cost?", a: "The Essential annual retainer is S$980 a year and covers the AGM and the annual return. Incorporation starts at S$1,280. Changes during the year, such as appointing a director, start from S$150. All prices are on FD Menu." },
  { q: "Can you take over from our current company secretary?", a: "Yes. Tick \"Move from our current company secretary\" when you contact us, and we arrange the handover of your registers and documents." },
  { q: "Which deadlines does the dashboard track?", a: "The AGM (within 6 months of the financial year end), the annual return (within 7 months), the estimated chargeable income (within 3 months) and Form C-S / C (30 November of the Year of Assessment). Some companies do not need every filing; we confirm this with you." },
  { q: "How do we sign in to the dashboard?", a: "With your email address. Each time, a 6-digit code is sent to it; enter the code and your dashboard opens. There is no password to remember." },
  { q: "Can we ask for changes through the dashboard?", a: "Yes. Send a request, for example to appoint a director or transfer shares, and follow it from received to completed." },
  { q: "Who can see our company's information?", a: "Only the people you ask us to add, and the Founders Doc team looking after your company. Files are kept private and open through short-lived links." },
  { q: "Where are our identity (KYC) documents kept?", a: "In a locked section that only named members of the Founders Doc team can open. Every view, upload and deletion is logged." },
  { q: "Do you do XBRL financial statements?", a: "Yes, as an add-on for companies that file their financial statements in XBRL with ACRA (S$1,200 to S$1,800 a year)." },
  { q: "Does it replace legal advice?", a: "No. For advice on your company's structure, shareholders' agreements or a dispute, talk to a Founders Doc lawyer through FD Consult." },
];

export default function FdCosecPage() {
  const crumbs = [
    { name: "Home", href: "/" },
    { name: "FD Cosec", href: "/fd-cosec" },
  ];
  return (
    <main className="fe">
      <TemplateLd crumbs={crumbs} faqs={FAQS} page={{ url: URL, name: TITLE, description: DESCRIPTION }} />

      <section className="fe-hero">
        <div className="fe-side">
          <div>
            <FdCosecTabs on="companies" />
            <p className="fe-eye">FD Cosec · For Singapore companies</p>
            <h1>Your company records, in one secure place.</h1>
            <p className="fe-lead">Corporate secretarial services for Singapore companies, with a dashboard where every deadline, officer, shareholder and document is kept up to date for you.</p>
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
              <a className="fe-btn ghost" href="#try">
                Work out your deadlines
              </a>
            </div>
          </div>
          <p className="fe-foot">
            Already a client?{" "}
            <Link href="/fd-cosec/clients-access" className="fe-link">
              Sign in to your dashboard ›
            </Link>
          </p>
        </div>
        <div className="fe-main" id="how-it-looks">
          <Showcase shots={SHOTS} address="foundersdoc.com/cosec" />
        </div>
      </section>

      <div className="fe-wrap">
        <section className="fe-sec" aria-labelledby="fc-features">
          <p className="fe-kick">What you get</p>
          <h2 id="fc-features">Your company secretary and your records, together</h2>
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

        <section className="fe-sec" id="try" aria-labelledby="fc-try">
          <p className="fe-kick">Try it</p>
          <h2 id="fc-try">When are your filings due?</h2>
          <p className="fe-sub">Pick your financial year end: the deadlines update straight away, worked out the same way as on the dashboard. Nothing is sent or saved.</p>
          <DeadlineTry />
        </section>

        <section className="fe-sec" id="prices" aria-labelledby="fc-prices">
          <p className="fe-kick">Prices</p>
          <h2 id="fc-prices">Clear prices, in Singapore dollars</h2>
          <ul className="fe-prices">
            {PRICES.map((p, n) => (
              <li key={p.name} className={n === 0 ? "main" : ""}>
                <span className="nm">{p.name}</span>
                <span className="pr">
                  {p.price}
                  {p.per && <small> {p.per}</small>}
                </span>
                <ul>
                  {p.items.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p className="fe-sub fe-after">
            XBRL support for the AGM is an add-on (S$1,200 to S$1,800 a year). <a href="/fd-menu#fd-cosec">See all FD Cosec prices on FD Menu ›</a>
          </p>
        </section>

        <section className="fe-sec" aria-labelledby="fc-steps">
          <p className="fe-kick">Getting started</p>
          <h2 id="fc-steps">Up and running in three steps</h2>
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

      <section className="fe-start" id="get-started" aria-labelledby="fc-signup">
        <div className="fe-side">
          <div>
            <p className="fe-eye">Get started</p>
            <h2>Tell us about your company.</h2>
            <p className="fe-lead">A few short questions about your Singapore company. We turn your answers into an email for you to send us. Here is what happens next.</p>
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
            Already a client?{" "}
            <Link href="/fd-cosec/clients-access" className="fe-link">
              Sign in to your dashboard ›
            </Link>
          </p>
        </div>
        <div className="fe-main">
          <div className="fe-card">
            <p className="fe-card-eye">Contact Founders Doc</p>
            <h3 id="fc-signup">Get started with FD Cosec</h3>
            <CosecSignupForm />
          </div>
        </div>
      </section>

      <div className="fe-wrap">
        <section className="fe-sec" aria-labelledby="fc-faq">
          <p className="fe-kick">FAQ</p>
          <h2 id="fc-faq">Common questions</h2>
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
          <h2>Ready to put your company in order?</h2>
          <p>For Singapore companies. A Founders Doc lawyer is one click away if you want help.</p>
          <a className="fe-btn gold" href="#get-started">
            Contact Founders Doc to get started <span aria-hidden="true">→</span>
          </a>
        </section>
        <p className="fe-also">
          Provide company secretarial services? <Link href="/fd-cosec/providers">FD Cosec for providers</Link> · Also from Founders Doc: <Link href="/fd-esop">FD ESOP</Link> · <Link href="/e-signature">FD Sign</Link> · <a href="/fd-consult">FD Consult</a> · <a href="/fd-menu">FD Menu</a>
        </p>
        <p className="fe-disc">
          This page is general information, not legal advice. For advice on your company, <a href="/fd-consult">talk to a Founders Doc lawyer</a>.
        </p>
      </div>
    </main>
  );
}
