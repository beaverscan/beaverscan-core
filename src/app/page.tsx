/**
 * Root page — redirect to the default locale.
 *
 * With localePrefix: 'as-needed', the next-intl middleware handles the
 * redirect from '/' to '/en' at runtime. This file provides an explicit
 * permanent redirect as a safety net for edge cases where the middleware
 * does not run (e.g. direct static exports or misconfigured deployments).
 */
import { redirect } from "next/navigation";

export default function RootPage() {
  redirect("/en");
}
