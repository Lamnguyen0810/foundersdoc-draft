import type { Metadata } from "next";
import Link from "next/link";
import { SITE, ORGANIZATION, ldJson } from "@/lib/seo";
import { SIGN_LIVE } from "@/lib/products/compare";
import { ETA_URL, GUIDES, GUIDES_CHECKED, GUIDE_RELATED, guidePath, type Guide } from "@/lib/products/esign-guides";
import { MANAGED_PATH } from "@/lib/products/managed-signing";
import { Breadcrumbs, Disclaimer, Faqs, TemplateLd } from "../templates/parts";
import TemplateCta from "../templates/TemplateCta";
import "../templates/templates.css";

/** 0327: one FD Sign guide page, drawn from its data (lib/products/esign-guides.ts). Used by
 *  /e-signature/<guide> and by /e-signature/managed-signing, which has its own button and prices. */

export function guideMetadata(g: Guide): Metadata {
  const url = `${SITE}${guidePath(g)}`;
  return {
    title: { absolute: g.title },
    description: g.description,
    robots: { index: true, follow: true },
    alternates: { canonical: url },
    openGraph: { title: g.title, description: g.description, url, siteName: "Founders Doc", type: "article", ...(firstImage(g) ? { images: [{ url: `${SITE}${firstImage(g)!.src}`, width: firstImage(g)!.width, height: firstImage(g)!.height, alt: firstImage(g)!.alt }] } : {}) },
  };
}

function firstImage(g: Guide) {
  for (const s of g.sections) for (const st of s.steps ?? []) if (st.image) return st.image;
  return undefined;
}

function serviceLd(g: Guide, url: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    name: g.short,
    description: g.description,
    url,
    areaServed: "SG",
    provider: ORGANIZATION,
    offers: (g.offers ?? []).map((o) => ({ "@type": "Offer", name: o.name, price: o.price.toFixed(2), priceCurrency: "SGD", url })),
  };
}

export default function GuideView({ g }: { g: Guide }) {
  const url = `${SITE}${guidePath(g)}`;
  const crumbs = [
    { name: "Home", href: "/" },
    { name: "FD Sign", href: "/e-signature" },
    { name: g.short, href: guidePath(g) },
  ];
  const cta = g.cta?.label ?? (SIGN_LIVE ? "Send a document for signing" : "Try FD Sign free");
  const ctaHref = g.cta?.href ?? "/fd-sign/new";
  const source = `guide:${g.slug}`;
  const others = GUIDES.filter((x) => x.slug !== g.slug);

  return (
    <main className="tpl">
      <TemplateLd crumbs={crumbs} faqs={g.faqs} page={{ url, name: g.title, description: g.description }} />
      {g.offers && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(serviceLd(g, url)) }} />}
      <div className="wrap tpl-wrap">
        <Breadcrumbs items={crumbs} />
        <header className="tpl-hero">
          <span className="kicker">{g.kicker}</span>
          <h1>{g.h1}</h1>
          <p className="tpl-lead">{g.lead}</p>
          <div className="tpl-hero-actions">
            <TemplateCta href={ctaHref} label={cta} source={source} />
            <a className="tpl-link" href={`#${g.sections[0].id}`}>
              {g.sections[0].h2} ›
            </a>
          </div>
          {g.basis && (
            <span className="tpl-small">
              Based on the{" "}
              <a href={ETA_URL} rel="noopener" target="_blank">
                {g.basis}
              </a>
              , as read on Singapore Statutes Online, {GUIDES_CHECKED}
            </span>
          )}
        </header>

        {g.sections.map((s) => (
          <section className="tpl-section" aria-labelledby={s.id} key={s.id}>
            <h2 id={s.id}>{s.h2}</h2>
            {s.intro && <p style={{ marginBottom: 14 }}>{s.intro}</p>}
            {s.paras?.map((p) => (
              <p key={p.slice(0, 40)} style={{ marginBottom: 12 }}>
                {p}
              </p>
            ))}
            {s.steps && (
              <ol className="tpl-guide-steps">
                {s.steps.map((st, i) => (
                  <li key={st.title}>
                    <div>
                      <span className="tpl-step-n" aria-hidden="true">
                        {i + 1}
                      </span>
                      <h3>{st.title}</h3>
                      <p>{st.text}</p>
                    </div>
                    {st.image && (
                      /* eslint-disable-next-line @next/next/no-img-element -- a plain image: sized, lazy, described, no optimiser needed */
                      <img src={st.image.src} alt={st.image.alt} width={st.image.width} height={st.image.height} loading={i === 0 && s === g.sections[0] ? "eager" : "lazy"} decoding="async" />
                    )}
                  </li>
                ))}
              </ol>
            )}
            {s.points && (
              <dl className={s.gold ? "tpl-points tpl-points-law" : "tpl-points"}>
                {s.points.map((p) => (
                  <div key={p.label}>
                    <dt>{p.label}</dt>
                    <dd>{p.text}</dd>
                  </div>
                ))}
              </dl>
            )}
            {s.list && (
              <ul className="tpl-list">
                {s.list.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
            {s.image && (
              <figure className="tpl-guide-figure">
                {/* eslint-disable-next-line @next/next/no-img-element -- a plain image: sized, lazy, described */}
                <img src={s.image.src} alt={s.image.alt} width={s.image.width} height={s.image.height} loading="lazy" decoding="async" />
                {s.caption && <figcaption>{s.caption}</figcaption>}
              </figure>
            )}
            {s.note && (
              <p className="tpl-small" style={{ marginTop: 12 }}>
                {s.note}
              </p>
            )}
          </section>
        ))}

        <Faqs items={g.faqs} />

        <section className="tpl-section" aria-labelledby="guide-related">
          <h2 id="guide-related">Related</h2>
          <ul className="tpl-reading tpl-related">
            {g.slug !== "managed-signing" && (
              <li>
                <Link href={MANAGED_PATH}>Managed signing</Link> — we send it, chase every signer and file the signed copy
              </li>
            )}
            {others.map((o) => (
              <li key={o.slug}>
                <Link href={guidePath(o)}>{o.h1}</Link>
              </li>
            ))}
            {GUIDE_RELATED.map((r) => (
              <li key={r.href}>
                <Link href={r.href}>{r.title}</Link> — {r.text}
              </li>
            ))}
          </ul>
        </section>

        <section className="tpl-band" aria-label={cta}>
          <h2>{g.band.title}</h2>
          <p>{g.band.text}</p>
          <div className="tpl-band-actions">
            <TemplateCta href={ctaHref} label={cta} source={`${source}:end`} />
            <Link className="tpl-link" href="/fd-consult">
              Talk to a lawyer ›
            </Link>
          </div>
        </section>
        <Disclaimer />
      </div>
    </main>
  );
}
