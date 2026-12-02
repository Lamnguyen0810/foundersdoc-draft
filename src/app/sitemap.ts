import type { MetadataRoute } from "next";
import { draftHref } from "@/lib/doc-links";
import { STATIC_ARTICLES } from "@/lib/blog/html";
import { publishedCards } from "@/lib/blog/store";
import { loadDocTypes } from "@/lib/doctypes.server";
import { PUBLIC_PAGES, SITE } from "@/lib/seo";
import { COMPARE_PATH } from "@/lib/products/compare";
import { LAW_PATH } from "@/lib/products/esign-law";
import { GUIDES, GUIDES_UPDATED, guidePath } from "@/lib/products/esign-guides";
import { MANAGED_PATH } from "@/lib/products/managed-signing";
import { TEMPLATES_UPDATED, templatePaths } from "@/lib/templates/data";

/**
 * /sitemap.xml — every public page: the marketing site, the blog (the
 * articles written as files and the ones published from Admin), /draft and
 * each live document's own link, and the template pages (lib/templates). Rebuilt at most once an hour, so a new
 * document or blog post shows up without a deploy.
 */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [docs, posts] = await Promise.all([
    loadDocTypes()
      .then((r) => r.docTypes)
      .catch(() => []),
    publishedCards().catch(() => []),
  ]);
  const page = (path: string, priority: number, lastModified?: string | null): MetadataRoute.Sitemap[number] => ({
    url: `${SITE}${path}`,
    ...(lastModified ? { lastModified } : {}),
    priority,
  });
  const fromFiles = new Set(STATIC_ARTICLES.map((a) => a.slug));
  return [
    /* the article list's canonical address ends in "/" (0215) */
    ...PUBLIC_PAGES.map((p) => page(p ? `/${p}${p === "resources/all" ? "/" : ""}` : "", p ? 0.6 : 1)),
    page("/draft", 0.9),
    /* 0226: FD Sign compared with DocuSign, Dropbox Sign (HelloSign) and PandaDoc, on one page */
    page(COMPARE_PATH, 0.7),
    /* 0238: is e-signature legal in Singapore? (the Electronic Transactions Act, plainly) */
    page(LAW_PATH, 0.7),
    /* 0242: the FD Sign guides (how to sign a PDF online, electronic vs digital signature, witnesses) */
    ...GUIDES.map((g) => page(guidePath(g), 0.7, GUIDES_UPDATED)),
    /* 0327: managed signing, the done-for-you service */
    page(MANAGED_PATH, 0.7, "2026-12-02"),
    ...docs.map((d) => page(draftHref(d.slug), d.slug === "nda" ? 0.9 : 0.8)),
    ...templatePaths().map((p) => page(p, p.split("/").length > 3 ? 0.8 : 0.7, TEMPLATES_UPDATED)),
    ...STATIC_ARTICLES.map((a) => page(`/resources/${a.slug}`, 0.7)),
    ...posts.filter((p) => !fromFiles.has(p.slug)).map((p) => page(`/resources/${p.slug}`, 0.7, p.published_at)),
  ];
}
