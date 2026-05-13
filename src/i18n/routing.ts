/**
 * Routing configuration for next-intl v4.
 *
 * Locales: 'en' (primary, fully active) + 'es' (architecture mounted from day 1,
 * some strings marked __TODO_ES__ pending human review).
 *
 * Pathnames are NOT translated in this phase (weeks 3-4). Both locales share the
 * same URL structure: /en/dashboard, /es/dashboard, etc. The architect should
 * revisit localized pathnames in week 11 if desired.
 *
 * localePrefix 'as-needed': the default locale ('en') is served without a prefix
 * at '/', while '/es/...' always carries the prefix. next-intl middleware
 * redirects '/' -> '/en/' transparently.
 */
import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "es"],
  defaultLocale: "en",
  localePrefix: "as-needed",
});

/** Union of all supported locale strings. */
export type Locale = (typeof routing.locales)[number];
