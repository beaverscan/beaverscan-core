import { setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/ui-beaverscan/app-shell";
import { SurvivalClient } from "./survival-client";

type SurvivalPageProps = {
  params: Promise<{ locale: string }>;
};

/**
 * /[locale]/dashboard/survival — Survival predictor page.
 *
 * Server shell: sets locale, validates route, wraps in AppShell with the
 * correct sidebar section highlighted. All data access and rendering
 * is delegated to SurvivalClient (client component, reads Zustand store).
 */
export default async function SurvivalPage({
  params,
}: SurvivalPageProps): Promise<React.JSX.Element> {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <AppShell locale={locale as Locale} currentSection="survival">
      <SurvivalClient />
    </AppShell>
  );
}
