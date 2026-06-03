/**
 * Next.js App Router sitemap.
 *
 * Returns MetadataRoute.Sitemap for all public, indexable routes.
 * Generated at build time (static export).
 *
 * Convention:
 *  - Default locale 'en' is served without a prefix (localePrefix: 'as-needed').
 *  - Secondary locale 'es' carries the /es/ prefix.
 *  - Pages that are only meaningful with a loaded save (/analyze, /dashboard/*)
 *    are excluded — they have no stable content for crawlers.
 *  - /s/[id] shares are excluded — they are ephemeral (30-day TTL).
 */

import type { MetadataRoute } from "next";

const BASE_URL = "https://beaverscan.app";

/** Date of the last significant content update for static pages. */
const LAST_MODIFIED = new Date("2026-06-03");

export default function sitemap(): MetadataRoute.Sitemap {
  const locales = ["en", "es"] as const;

  /**
   * Build a sitemap entry for each locale of a given path.
   * Default locale ('en') uses the canonical path without prefix.
   * Secondary locales carry the locale prefix.
   */
  function entries(path: string): MetadataRoute.Sitemap {
    return locales.map((locale) => {
      const url =
        locale === "en"
          ? `${BASE_URL}${path}`
          : `${BASE_URL}/${locale}${path}`;
      return {
        url,
        lastModified: LAST_MODIFIED,
        changeFrequency: "monthly" as const,
        priority: path === "/" ? 1.0 : 0.6,
      };
    });
  }

  return [
    // Landing page — highest priority
    ...entries("/"),
    // Legal / informational pages
    ...entries("/privacy"),
    ...entries("/legal"),
    ...entries("/about"),
  ];
}
