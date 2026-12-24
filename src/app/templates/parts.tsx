import Link from "next/link";
import type { ReactNode } from "react";
import { SITE, ORGANIZATION, ldJson } from "@/lib/seo";
import { TRIAL } from "@/lib/billing/plans";
import { TEMPLATES, type Faq, type TemplateDoc } from "@/lib/templates/data";
import TemplateCta from "./TemplateCta";

/** Shared pieces of the template pages (/templates, /templates/<doc>, /templates/<doc>/<country>). */

export type Crumb = { name: string; href: string };

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav className="tpl-crumbs" aria-label="Breadcrumb">
      <ol>
        {items.map((c, i) => (
          <li key={c.href}>
            {i < items.length - 1 ? <Link href={c.href}>{c.name}</Link> : <span aria-current="page">{c.name}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * 0440 (the standard for every public SEO page): the top of the page split like the Cosec sign-in and FD Sign's
 * front door. Left, on black: breadcrumbs, the gold eyebrow, the H1, the lead and up to four points with gold tiles.
 * Right, on the light page: a white card with the way in (button, price line, second link, tip). Every word and
 * link that was in the old hero is still here; only where it sits changes. One H1, no new headings.
 */
export type HeroPoint = { label: string; href?: string };

export function SplitHero({ crumbs, kicker, h1, lead, points = [], pointsLabel, card }: { crumbs: Crumb[]; kicker?: ReactNode; h1: ReactNode; lead?: ReactNode; points?: HeroPoint[]; pointsLabel: string; card: ReactNode }) {
  return (
    <header className="tpl-split">
      <div className="tpl-split-side">
        <Breadcrumbs items={crumbs} />
        <div className="tpl-split-body">
          {kicker && <span className="kicker">{kicker}</span>}
          <h1>{h1}</h1>
          {lead && <p className="tpl-lead">{lead}</p>}
          {points.length > 0 && (
            <ul className="tpl-split-list" aria-label={pointsLabel}>
              {points.slice(0, 4).map((pt) => (
                <li key={pt.label}>
                  <span className="ic" aria-hidden="true">
                    ✓
                  </span>
                  {pt.href ? <a href={pt.href}>{pt.label}</a> : <span>{pt.label}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="tpl-split-main">
        <div className="tpl-split-card">
          <p className="tpl-split-eye">Get started</p>
          {card}
        </div>
      </div>
    </header>
  );
}

/** BreadcrumbList + (optionally) FAQPage, as one JSON-LD graph. */
export function TemplateLd({ crumbs, faqs, page }: { crumbs: Crumb[]; faqs?: Faq[]; page: { url: string; name: string; description: string } }) {
  const graph: Record<string, unknown>[] = [
    {
      "@type": "WebPage",
      "@id": `${page.url}#page`,
      url: page.url,
      name: page.name,
      description: page.description,
      inLanguage: "en",
      publisher: { "@id": ORGANIZATION["@id"] },
      breadcrumb: { "@id": `${page.url}#breadcrumb` },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${page.url}#breadcrumb`,
      itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE}${c.href}` })),
    },
  ];
  if (faqs?.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${page.url}#faq`,
      mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson({ "@context": "https://schema.org", "@graph": graph }) }} />;
}

export function Faqs({ items, title = "Common questions" }: { items: Faq[]; title?: string }) {
  if (!items.length) return null;
  return (
    <section className="tpl-section" aria-labelledby="tpl-faq">
      <h2 id="tpl-faq">{title}</h2>
      <div className="tpl-faqs">
        {items.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Steps({ docShort }: { docShort: string }) {
  const steps = [
    { n: "1", t: "Answer a few questions", d: "Plain English, one at a time. Skip anything you are unsure of." },
    { n: "2", t: `FD AI drafts your ${docShort}`, d: "From Founders Doc's own lawyer-written wording, shaped around your answers." },
    { n: "3", t: "Check, edit and download", d: "Change any wording, ask FD AI to explain a clause, then download it as Word." },
  ];
  return (
    <section className="tpl-section" aria-labelledby="tpl-how">
      <h2 id="tpl-how">How it works</h2>
      <ol className="tpl-steps">
        {steps.map((s) => (
          <li key={s.n}>
            <span className="tpl-step-n" aria-hidden="true">
              {s.n}
            </span>
            <strong>{s.t}</strong>
            <span>{s.d}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 0238: after drafting, the next step is signing. Each template leads to FD Sign (and, for Singapore, to the e-signature law page). */
export function SignNext({ docShort, source, singapore = false, note }: { docShort: string; source: string; singapore?: boolean; note?: string }) {
  return (
    <section className="tpl-section" aria-labelledby="tpl-sign">
      <h2 id="tpl-sign">Then send it for signing</h2>
      <p style={{ marginBottom: 14 }}>
        When your {docShort} is final, send the PDF or Word file for e-signature with <Link href="/e-signature">FD Sign</Link>. Signers need no account: a private link,
        a code sent to their email, and an audit trail on the signed copy.
      </p>
      {note && <p className="tpl-small" style={{ marginBottom: 14 }}>{note}</p>}
      <div className="tpl-hero-actions">
        <TemplateCta href="/fd-sign/new" label="Send it for signing" source={`${source}:sign`} className="btn btn-black tpl-cta" />
        {singapore ? (
          <Link className="tpl-link" href="/e-signature/is-e-signature-legal-in-singapore">
            Is e-signature legal in Singapore? ›
          </Link>
        ) : (
          <Link className="tpl-link" href="/e-signature/how-to-sign-a-pdf-online">
            How to sign a PDF online ›
          </Link>
        )}
      </div>
    </section>
  );
}

/** The closing call to action. */
export function CtaBand({ href, label, source, title }: { href: string; label: string; source: string; title: string }) {
  return (
    <section className="tpl-band" aria-label="Start drafting">
      <h2>{title}</h2>
      <p>
        Your first {TRIAL.credits} documents are free · no card needed. A Founders Doc lawyer is one click away if you want a review.
      </p>
      <div className="tpl-band-actions">
        <TemplateCta href={href} label={label} source={source} />
        <Link className="tpl-link" href="/pricing">
          Check out our pricing ›
        </Link>
      </div>
    </section>
  );
}

export function Disclaimer() {
  return (
    <p className="tpl-note">
      This page is general information, not legal advice. Every deal is different — for advice on your situation,{" "}
      <a href="/fd-consult">talk to a Founders Doc lawyer</a>.
    </p>
  );
}

/** The documents that come before or after this one, each with a line on why (SEO checks 9–11 Nov). */
export function RelatedTemplates({ items }: { items: TemplateDoc["related"] }) {
  if (!items?.length) return null;
  return (
    <section className="tpl-section" aria-labelledby="tpl-related">
      <h2 id="tpl-related">Related templates</h2>
      <ul className="tpl-reading tpl-related">
        {items.map((r) => (
          <li key={r.href}>
            <Link href={r.href}>{r.title}</Link> — {r.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Links to the other template pages, so every page leads to the rest (and search engines find them all). */
export function MoreTemplates({ current }: { current: string }) {
  const others = TEMPLATES.filter((t) => t.slug !== current);
  return (
    <section className="tpl-section" aria-labelledby="tpl-more">
      <h2 id="tpl-more">More free templates</h2>
      <ul className="tpl-chips">
        {others.map((t) => (
          <li key={t.slug}>
            <Link href={`/templates/${t.slug}`}>
              <span aria-hidden="true">{t.icon}</span> {t.short} template
            </Link>
          </li>
        ))}
        <li>
          <Link href="/templates">All templates</Link>
        </li>
      </ul>
    </section>
  );
}
