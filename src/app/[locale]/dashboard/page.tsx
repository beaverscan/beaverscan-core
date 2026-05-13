import { setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/ui-beaverscan/app-shell";
import { DashboardOverview } from "./overview-client";

type DashboardPageProps = {
  params: Promise<{ locale: string }>;
};

/**
 * /[locale]/dashboard — Overview page.
 *
 * Architecture decision: server component as a thin shell that calls
 * setRequestLocale, validates the locale, wraps in AppShell with the correct
 * sidebar section, then delegates to <DashboardOverview /> (a "use client"
 * component) for all store access and rendered output.
 *
 * Note: AppShell is provided here (not in the layout) so each dashboard page
 * can specify its own currentSection for correct sidebar highlighting.
 */
export default async function DashboardPage({
  params,
}: DashboardPageProps): Promise<React.JSX.Element> {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <AppShell locale={locale as Locale} currentSection="overview">
      <DashboardOverview locale={locale as Locale} />
    </AppShell>
  );
}
