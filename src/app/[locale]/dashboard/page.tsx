import { setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { notFound } from "next/navigation";
import { DashboardOverview } from "./overview-client";

type DashboardPageProps = {
  params: Promise<{ locale: string }>;
};

/**
 * /[locale]/dashboard — Overview page.
 *
 * Architecture decision: server component as a thin shell that only calls
 * setRequestLocale and validates the locale, then delegates to
 * <DashboardOverview /> (a "use client" component) for all store access and
 * rendered output. This keeps the page compatible with App Router's server
 * rendering while allowing Zustand hooks in the child.
 *
 * The split avoids marking the whole page "use client" (which would lose
 * the benefit of server-side locale setup) while keeping the store consumer
 * isolated in a dedicated client component file.
 */
export default async function DashboardPage({
  params,
}: DashboardPageProps): Promise<React.JSX.Element> {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <DashboardOverview locale={locale as Locale} />;
}
