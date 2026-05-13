/**
 * Per-request i18n configuration for next-intl v4.
 *
 * Called on every server render. Resolves the locale from the [locale] segment,
 * validates it against the routing config, and loads the corresponding messages.
 * Falls back to the defaultLocale when an unrecognized locale is received (e.g.
 * static assets matched by the [locale] catch-all before the middleware runs).
 */
import { getRequestConfig } from "next-intl/server";
import { routing, type Locale } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  // requestLocale is a Promise<string | undefined> in next-intl v4.
  let locale = await requestLocale;

  // Validate and fall back to defaultLocale when the segment value is missing
  // or not in the supported list (e.g. a request that bypassed the middleware).
  if (!locale || !routing.locales.includes(locale as Locale)) {
    locale = routing.defaultLocale;
  }

  return {
    locale,
    messages: (
      await import(`../../messages/${locale}.json`)
    ).default as Record<string, unknown>,
  };
});
