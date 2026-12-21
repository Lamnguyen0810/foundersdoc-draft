import Link from "next/link";
import { PRODUCTS } from "@/lib/products/data";
import { SITE } from "@/lib/seo";
import { productMetadata } from "../e-signature/ProductPage";
import { TemplateLd } from "../templates/parts";
import Icon, { type IconName } from "../cosec/ui/Icon";
import Showcase from "./Showcase";
import VestingTry from "./VestingTry";
import SignupForm from "./SignupForm";
import "./signup.css";
import "./fd-esop.css";

/**
 * /fd-esop (0418; Rachel, 21 Dec 2026: "the link should end with fd esop"; "the ESOP landing page should have
 * examples of how the dashboard looks"): FD ESOP's public landing page, in the look of the dashboard's own sign-in
 * page (black panel beside the content). Screens to click through, a vesting calculator to try, the FAQ, and
 * "Contact Founders Doc" on the same page (#get-started). /esop-software forwards here. The app itself is /esop.
 */
export const metadata = productMetadata(PRODUCTS.esop);

const p = PRODUCTS.esop;
const TABS = ["Dashboard", "Approve a vesting", "A holder", "Documents"];
const POINTS: ReadonlyArray<readonly [IconName, string, string]> = [
  ["users", "Option holders and grants", "Every holder, grant and top-up, for active holders and leavers."],
  ["calendar", "Vesting worked out for you", "Every tranche date from one vesting start, with alerts before each one."],
  ["check", "Approvals", "Your approvers approve certificates on the dashboard or straight from an email."],
  ["folder", "All your ESOP documents", "Rules, resolutions, Letters of Grant and certificates in one place."],
];
const FEATURE_ICONS: IconName[] = ["users", "calendar", "clock", "check", "pen", "folder", "lock"];
const NEXT: ReadonlyArray<readonly [IconName, string, string]> = [
  ["mail", "You send us the email", "Your answers are written into an email to Founders Doc. Send it from your own email."],
  ["chat", "We get back to you", "Founders Doc replies to talk through your plan and what you need."],
  ["building", "We set up your dashboard", "We create it with you and can load your existing register and documents."],
  ["users", "You invite your team", "Choose who approves, who can open it, and who is reminded before each vesting."],
];

export default function FdEsopPage() {
  const url = `${SITE}/${p.slug}`;
  const crumbs = [
    { name: "Home", href: "/" },
    { name: p.name, href: `/${p.slug}` },
  ];
  const shots = (p.gallery ?? []).map((g, n) => ({ ...g, tab: TABS[n] ?? g.caption }));
  return (
    <main className="fe">
      <TemplateLd crumbs={crumbs} faqs={p.faqs} page={{ url, name: p.title, description: p.description }} />

      <section className="fe-hero">
        <div className="fe-side">
          <div>
            <p className="fe-eye">FD ESOP · For Singapore companies</p>
            <h1>Your share option plan, in one secure place.</h1>
            <p className="fe-lead">{p.lead}</p>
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
                Try the vesting calculator
              </a>
            </div>
          </div>
          <p className="fe-foot">
            {p.small}. Already have a dashboard?{" "}
            <Link href="/esop" className="fe-link">
              Open it ›
            </Link>
          </p>
        </div>
        <div className="fe-main" id="how-it-looks">
          <Showcase shots={shots} />
        </div>
      </section>

      <div className="fe-wrap">
        <section className="fe-sec" aria-labelledby="fe-features">
          <p className="fe-kick">What it does</p>
          <h2 id="fe-features">Everything your ESOP needs, kept up to date</h2>
          <ul className="fe-grid">
            {p.features.map((f, n) => (
              <li key={f.label}>
                <span className="ic" aria-hidden="true">
                  <Icon name={FEATURE_ICONS[n] ?? "check"} size={18} />
                </span>
                <b>{f.label}</b>
                <span>{f.text}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="fe-sec" id="try" aria-labelledby="fe-try-h">
          <p className="fe-kick">Try it</p>
          <h2 id="fe-try-h">See how a grant vests</h2>
          <p className="fe-sub">Change the numbers: the tranches and what has vested today update as you type. Nothing is sent or saved.</p>
          <VestingTry />
        </section>

        <section className="fe-sec" aria-labelledby="fe-steps">
          <p className="fe-kick">{p.stepsTitle}</p>
          <h2 id="fe-steps">Up and running in three steps</h2>
          <ol className="fe-steps">
            {p.steps.map((s, n) => (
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

      <section className="fe-start" id="get-started" aria-labelledby="pp-signup">
        <div className="fe-side">
          <div>
            <p className="fe-eye">Get started</p>
            <h2>Tell us about your plan.</h2>
            <p className="fe-lead">A few short questions about your Singapore company. We turn your answers into an email for you to send us. Here is what happens next.</p>
            <ol className="fe-list fe-next">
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
          <p className="fe-foot">Prefer to talk first? Write to administrator@foundersdoc.com.</p>
        </div>
        <div className="fe-main">
          <div className="fe-card">
            <p className="fe-card-eye">Contact Founders Doc</p>
            <h3 id="pp-signup">Get started with FD ESOP</h3>
            <SignupForm />
          </div>
        </div>
      </section>

      <div className="fe-wrap">
        <section className="fe-sec" aria-labelledby="fe-faq">
          <p className="fe-kick">FAQ</p>
          <h2 id="fe-faq">Common questions</h2>
          <div className="fe-faqs">
            {p.faqs.map((f, n) => (
              <details key={f.q} open={n === 0}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="fe-band" aria-label="Get started">
          <h2>Ready to put your ESOP in one place?</h2>
          <p>{p.small}. A Founders Doc lawyer is one click away if you want help.</p>
          <a className="fe-btn gold" href="#get-started">
            Contact Founders Doc to get started <span aria-hidden="true">→</span>
          </a>
        </section>
        <p className="fe-also">
          Also from Founders Doc: <Link href="/fd-cosec">FD Cosec</Link> · <Link href="/e-signature">FD Sign</Link> · <a href="/fd-consult">FD Consult</a> · <a href="/fd-menu">FD Menu</a>
        </p>
        <p className="fe-disc">
          This page is general information, not legal advice. For advice on your plan, <Link href="/fd-consult">talk to a Founders Doc lawyer</Link>.
        </p>
      </div>
    </main>
  );
}
