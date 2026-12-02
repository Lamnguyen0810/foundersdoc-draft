import Link from "next/link";
import type { Metadata } from "next";
import { SITE, ORGANIZATION, ldJson } from "@/lib/seo";
import type { Product } from "@/lib/products/data";
import { COMPARE_PATH, TOOLS } from "@/lib/products/compare";
import { LAW_PATH } from "@/lib/products/esign-law";
import { GUIDES, GUIDE_CARDS, guidePath } from "@/lib/products/esign-guides";
import { MANAGED_PATH, MANAGED_PRICES } from "@/lib/products/managed-signing";
import { Breadcrumbs, Disclaimer, Faqs, MoreTemplates, TemplateLd } from "../templates/parts";
import TemplateCta from "../templates/TemplateCta";
import "../templates/templates.css";

/** A public product page (FD Sign, the ESOP dashboard), in the template pages' look. */

export function productMetadata(p: Product): Metadata {
  const url = `${SITE}/${p.slug}`;
  return {
    title: { absolute: p.title },
    description: p.description,
    robots: { index: true, follow: true },
    alternates: { canonical: url },
    openGraph: { title: p.title, description: p.description, url, siteName: "Founders Doc", type: "website" },
  };
}

export default function ProductPage({ p }: { p: Product }) {
  const url = `${SITE}/${p.slug}`;
  const crumbs = [
    { name: "Home", href: "/" },
    { name: p.name, href: `/${p.slug}` },
  ];
  const app = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: p.name,
    url,
    description: p.description,
    applicationCategory: p.category,
    operatingSystem: "Web",
    publisher: ORGANIZATION,
  };
  return (
    <main className="tpl">
      <TemplateLd crumbs={crumbs} faqs={p.faqs} page={{ url, name: p.title, description: p.description }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(app) }} />
      <div className="wrap tpl-wrap">
        <Breadcrumbs items={crumbs} />
        <header className="tpl-hero">
          <span className="kicker">{p.kicker}</span>
          <h1>{p.h1}</h1>
          <p className="tpl-lead">{p.lead}</p>
          <div className="tpl-hero-actions">
            <TemplateCta href={p.cta.href} label={p.cta.label} source={`product:${p.slug}`} />
            <Link className="tpl-link" href={p.second.href}>
              {p.second.label}
            </Link>
          </div>
          <span className="tpl-small">{p.small}</span>
          {p.returning && (
            <span className="tpl-small" style={{ display: "block", marginTop: 6 }}>
              {p.returning.text}{" "}
              <Link className="tpl-link" href={p.returning.href}>
                {p.returning.label}
              </Link>
            </span>
          )}
        </header>

        {p.slug === "e-signature" && (
          <section className="tpl-section" id="guides" aria-labelledby="pp-guides">
            <h2 id="pp-guides">Guides</h2>
            <ul className="tpl-guides">
              {GUIDE_CARDS.map((c) => (
                <li key={c.href}>
                  <Link href={c.href}>
                    <b>{c.title}</b>
                    <span>{c.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="tpl-section" aria-labelledby="pp-features">
          <h2 id="pp-features">What {p.inSentence ?? p.name} does</h2>
          <dl className="tpl-points">
            {p.features.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="tpl-section" aria-labelledby="pp-steps">
          <h2 id="pp-steps">{p.stepsTitle}</h2>
          <ol className="tpl-steps">
            {p.steps.map((s, i) => (
              <li key={s.t}>
                <span className="tpl-step-n" aria-hidden="true">
                  {i + 1}
                </span>
                <strong>{s.t}</strong>
                <span>{s.d}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="tpl-section" aria-labelledby="pp-points">
          <h2 id="pp-points">{p.pointsTitle}</h2>
          <dl className="tpl-points tpl-points-law">
            {p.points.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* 0327: the done-for-you service, priced by the number of signatories */}
        {p.slug === "e-signature" && (
          <section className="tpl-section" id="managed" aria-labelledby="pp-managed">
            <h2 id="pp-managed">Rather we ran it for you?</h2>
            <p style={{ marginBottom: 14 }}>
              With managed signing, the Founders Doc team sets up the document, sends it, follows up with every signer and sends you the signed copy. One fixed price per document, by the number of signatories.
            </p>
            <dl className="tpl-points tpl-points-law">
              <div>
                <dt>1 to 3 signatories</dt>
                <dd>S${MANAGED_PRICES.upTo3}</dd>
              </div>
              <div>
                <dt>4 to 6 signatories</dt>
                <dd>S${MANAGED_PRICES.upTo6}</dd>
              </div>
              <div>
                <dt>7 to 10 signatories</dt>
                <dd>S${MANAGED_PRICES.upTo10}</dd>
              </div>
              <div>
                <dt>More than 10 signatories</dt>
                <dd>
                  S${MANAGED_PRICES.upTo10}, plus S${MANAGED_PRICES.extra} for each signatory after the 10th
                </dd>
              </div>
            </dl>
            <p style={{ marginTop: 14 }}>
              <Link className="tpl-link" href={MANAGED_PATH}>
                How managed signing works ›
              </Link>
            </p>
          </section>
        )}

        <Faqs items={p.faqs} />

        {p.slug === "e-signature" && (
          <section className="tpl-section" aria-labelledby="pp-compare">
            <h2 id="pp-compare">Guides and comparisons</h2>
            <ul className="tpl-chips">
              <li>
                <Link href={LAW_PATH}>Is e-signature legal in Singapore?</Link>
              </li>
              {GUIDES.map((g) => (
                <li key={g.slug}>
                  <Link href={guidePath(g)}>{g.short}</Link>
                </li>
              ))}
              <li>
                <Link href={COMPARE_PATH}>Best DocuSign alternatives</Link>
              </li>
              {TOOLS.filter((t) => t.id !== "docusign").map((t) => (
                <li key={t.id}>
                  <Link href={`${COMPARE_PATH}#${t.id}`}>{t.searchPhrase}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="tpl-section" aria-labelledby="pp-related">
          <h2 id="pp-related">Also from Founders Doc</h2>
          <ul className="tpl-chips">
            {p.related.map((r) => (
              <li key={r.href}>
                <Link href={r.href}>{r.label}</Link>
              </li>
            ))}
          </ul>
        </section>
        <MoreTemplates current="" />

        <section className="tpl-band" aria-label={p.cta.label}>
          <h2>{p.cta.label}</h2>
          <p>{p.small}. A Founders Doc lawyer is one click away if you want help.</p>
          <div className="tpl-band-actions">
            <TemplateCta href={p.cta.href} label={p.cta.label} source={`product:${p.slug}:end`} />
            <Link className="tpl-link" href="/contact">
              Talk to us ›
            </Link>
          </div>
        </section>
        <Disclaimer />
      </div>
    </main>
  );
}
