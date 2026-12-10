import type { MetadataRoute } from "next";
import { SITE } from "@/lib/seo";

/**
 * /robots.txt — the public site and /draft may be read by search engines
 * and AI assistants; the signed-in parts of FD AI may not. (Those pages
 * already say noindex; this saves crawlers the trip.)
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/auth/",
          "/billing",
          "/settings",
          "/login",
          /* 0340: /history, /usage and /signup are no longer blocked: Google had listed them from links
             without reading them ("Indexed, though blocked by robots.txt"). Reading them, it sees they are
             not for search (noindex, or a redirect to sign in) and drops them. */
          "/zzqa",
          "/draft/",
          "/my-options/",
          /* 0238: FD Sign's app and signers' private links (both noindex already) */
          "/fd-sign",
          "/sign/",
          /* 0364: the cosec dashboards (signed-in, noindex) */
          "/cosec",
        ],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
