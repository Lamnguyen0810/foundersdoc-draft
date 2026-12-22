import type { NextConfig } from "next";

/**
 * The marketing site and FD AI are ONE deployment on ONE domain.
 *
 * The nine static pages of foundersdoc.com live in `public/` untouched — same
 * markup, same inline stylesheets, same assets. These rewrites give them their
 * clean URLs back (`/about` rather than `/about.html`), which is what the old
 * standalone deployment did with `vercel.json`'s `cleanUrls`.
 *
 * `beforeFiles` matters: it runs ahead of the App Router, so `/` resolves to the
 * marketing homepage rather than being claimed by a Next.js page. Everything the
 * app owns — /draft, /login, /history, /usage, /api/* — is untouched here and
 * falls through to the App Router as normal.
 */
const SITE_PAGES = [
  "about",
  "contact",
  "fd-consult",
  "resources",
  "podcast",
  "coming-soon",
  "terms-of-service",
  "nda-vs-confidentiality-agreement",
  "before-you-sign-an-nda",
  "can-breaching-an-nda-be-expensive",
  "what-is-a-term-sheet",
  "is-a-term-sheet-legally-binding",
  "term-sheet-checklist",
  "term-sheet-mistakes",
  "how-to-draft-an-nda-online",
  /* 0342: a basic Privacy Policy (was a "Coming soon" stand-in) */
  "privacy-policy",
  /* 0388: the FD Menu (services and prices), rebuilt as a page of this site in place of the Canva one */
  "fd-menu",
];

const RESOURCE_ARTICLES = [
  "nda-vs-confidentiality-agreement",
  "before-you-sign-an-nda",
  "can-breaching-an-nda-be-expensive",
  "what-is-a-term-sheet",
  "is-a-term-sheet-legally-binding",
  "term-sheet-checklist",
  "term-sheet-mistakes",
  "how-to-draft-an-nda-online",
];

/**
 * Pages the old WordPress site had and every footer still links to. Until
 * each has a real page, a visitor lands somewhere sensible instead of a 404:
 * the terms go to the Terms of Service, the other two to "Coming soon".
 * Temporary (307) so search engines don't treat the stand-in as the page.
 * When a real page is built, delete its line here and add it to SITE_PAGES.
 */
const STAND_INS = [
  { source: "/terms-conditions", destination: "/terms-of-service" },
  { source: "/community-guidelines", destination: "/coming-soon?f=Our%20community%20guidelines" },
];

/**
 * Old WordPress addresses that search engines still list (6 Nov 2026: About Us,
 * Services, the template shop, Infographics, FD MXMN...). Since the new site went
 * live they were 404s, so Google was dropping them and the trust they had built
 * was lost. Permanent (308) redirects pass that on to the matching new page.
 * Add more from Search Console > Pages > "Not found (404)".
 */
const OLD_SITE = [
  { source: "/about-us", destination: "/about" },
  /* 0226: the three comparison pages became one */
  { source: "/e-signature/docusign-alternative", destination: "/e-signature/docusign-alternatives" },
  { source: "/e-signature/hellosign-alternative", destination: "/e-signature/docusign-alternatives#dropbox-sign" },
  { source: "/e-signature/pandadoc-alternative", destination: "/e-signature/docusign-alternatives#pandadoc" },
  { source: "/contact-us", destination: "/contact" },
  { source: "/services", destination: "/fd-consult" },
  { source: "/services/:path*", destination: "/fd-consult" },
  { source: "/product/:path*", destination: "/templates" },
  { source: "/shop", destination: "/templates" },
  { source: "/shop/:path*", destination: "/templates" },
  { source: "/infographics", destination: "/resources/all" },
  { source: "/resources/fundraising", destination: "/resources/all" },
  { source: "/blog", destination: "/resources/all" },
  /* 0342: one address for the blog list (menus linked to /resources, Google uses /resources/all) */
  { source: "/resources", destination: "/resources/all" },
  { source: "/category/:path*", destination: "/resources/all" },
  { source: "/tag/:path*", destination: "/resources/all" },
  { source: "/fd-mxmn", destination: "/" },
  { source: "/my-account", destination: "/login" },
  { source: "/my-account/:path*", destination: "/login" },
  /* 0340 (Search Console, 4 Dec 2026): the old WordPress addresses still in Google. Unknown addresses
     went to the login page (noindex) or a 404, so they were dropped instead of passing their trust on. */
  { source: "/author/:path*", destination: "/resources/all" },
  { source: "/videos", destination: "/podcast" },
  { source: "/courses", destination: "/resources/all" },
  { source: "/courses/:path*", destination: "/resources/all" },
  { source: "/case-studies", destination: "/fd-consult" },
  { source: "/resources/:cat(operational|ma|hr|company-docs|general)", destination: "/resources/all" },
  { source: "/resources/founder-vesting-clauses", destination: "/templates/co-founder-agreement" },
  { source: "/wp-content/uploads/:path*", destination: "/resources/all" },
  { source: "/terms-of-service-fdconsult", destination: "/terms-of-service" },
  { source: "/founders-doc-about-us", destination: "/about" },
  /* old blog posts, each to the closest page we have now */
  { source: "/founders-doc-ai-vs-lawyer-can-chatgpts-nda-survive-legal-scrutiny", destination: "/resources/how-to-draft-an-nda-online" },
  { source: "/employee-share-option-plans-esop-for-startups-explained", destination: "/fd-esop" },
  { source: "/lucky-shareholders-agreement", destination: "/templates/shareholders-agreement" },
  { source: "/summary-of-shareholder-rights", destination: "/templates/shareholders-agreement" },
  { source: "/hiring-as-a-startup", destination: "/templates/employment-contract" },
  { source: "/preparing-your-employment-docs-for-investors", destination: "/templates/employment-contract" },
  { source: "/depp-vs-heard-workplace-edition", destination: "/templates/employment-contract" },
  { source: "/co-founder-dispute-video", destination: "/templates/co-founder-agreement" },
  { source: "/fd-i-fundraising-101-world-cup-edition", destination: "/resources/what-is-a-term-sheet" },
  { source: "/advisor-agreement", destination: "/templates" },
  { source: "/setting-up-a-startup-in-singapore-watch-this-founders-doc", destination: "/podcast" },
  { source: "/:slug(aunty-rachels-.*)", destination: "/templates/nda" },
  { source: "/:slug(mcdonalds-ceo-fired-.*)", destination: "/templates/employment-contract" },
  {
    source:
      "/:slug(navigating-tough-times-.*|a-quick-guide-on-companies-act|a-guide-for-start-up-explorers|ma-cheat-sheet-startup-founders|flipping-into-singapore-a-quick-guide|legal-docs-journey-monopoly|game-changer-alert-.*|founders-doc-.*)",
    destination: "/resources/all",
  },
];

/* 0340: www.foundersdoc.com showed the same pages as foundersdoc.com (Google listed both); one address only */
const WWW = { source: "/:path*", has: [{ type: "host" as const, value: "www.foundersdoc.com" }], destination: "https://foundersdoc.com/:path*", permanent: true };

const nextConfig: NextConfig = {
  /* 0397: the built-in Letter of Engagement is no longer in public/ (it opened at /sign/forms/…). The routes that
     show or sign it read it from private/sign-forms, so it ships with them and nowhere else. */
  outputFileTracingIncludes: {
    "/sign/form/[slug]": ["./private/sign-forms/**"],
    "/api/sign/form/[slug]": ["./private/sign-forms/**"],
    "/api/sign/form/[slug]/pdf": ["./private/sign-forms/**"],
    "/api/sign/form/[slug]/view": ["./private/sign-forms/**"],
    "/api/fd-sign/links": ["./private/sign-forms/**"],
    /* 0426: the precedents the Generate document page fills in */
    "/api/cosec/generate": ["./private/cosec-templates/**"],
  },
  async redirects() {
    return [
      WWW,
      ...STAND_INS.map((r) => ({ ...r, permanent: false })),
      ...OLD_SITE.map((r) => ({ ...r, permanent: true })),
      /* 0341: each article also opened at /<slug> (no /resources/), a second copy Google ranked separately
         (/nda-vs-confidentiality-agreement: 188 impressions at #52). One address: /resources/<slug>. */
      ...RESOURCE_ARTICLES.map((p) => ({ source: `/${p}`, destination: `/resources/${p}`, permanent: true })),
      /* 0418 (Rachel, 21 Dec 2026): FD ESOP's page is /fd-esop. The old address and anything under it forward there. */
      { source: "/esop-software", destination: "/fd-esop", permanent: true },
      { source: "/esop-software/:path*", destination: "/fd-esop", permanent: true },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/index.html" },
        ...SITE_PAGES.map((p) => ({ source: `/${p}`, destination: `/${p}.html` })),
        // Trailing-slash variants, because links out in the wild have both.
        ...SITE_PAGES.map((p) => ({ source: `/${p}/`, destination: `/${p}.html` })),
        /* 0423 (Rachel, 21 Dec 2026): the client sign-in's public address. The page itself stays /cosec/access, which
           keeps working for links already sent. */
        { source: "/fd-cosec/clients-access", destination: "/cosec/access" },
        { source: "/resources/all", destination: "/resources.html" },
        { source: "/resources/all/", destination: "/resources.html" },
        ...RESOURCE_ARTICLES.map((p) => ({
          source: `/resources/${p}`,
          destination: `/${p}.html`,
        })),
        ...RESOURCE_ARTICLES.map((p) => ({
          source: `/resources/${p}/`,
          destination: `/${p}.html`,
        })),
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
