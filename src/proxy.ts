/**
 * Next.js proxy (formerly "middleware") for locale detection and routing.
 *
 * Next.js 16 renamed the "middleware" file convention to "proxy". The
 * underlying mechanism is identical — this exports a function that receives
 * NextRequest and returns NextResponse. next-intl's createMiddleware works
 * unchanged under the new filename.
 *
 * The matcher intentionally excludes:
 *  - /api/** — API routes handle their own auth/locale needs
 *  - /_next/** — Next.js internals (hot reload, RSC payloads, etc.)
 *  - /_vercel/** — Vercel platform internals
 *  - Any path containing a dot (.) in the last segment — static assets such as
 *    favicon.ico, robots.txt, images, fonts, etc.
 *
 * This pattern is the one recommended in the official next-intl v4 docs.
 */
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  matcher: [
    // Match all pathnames except those starting with /api, /_next, /_vercel,
    // and those that have a dot in the last path segment (static files).
    "/((?!api|_next|_vercel|.*\\..*).*)",
  ],
};
