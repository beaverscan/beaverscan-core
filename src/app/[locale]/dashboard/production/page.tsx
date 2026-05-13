import { setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/ui-beaverscan/app-shell";
import { ProductionClient } from "./production-client";

type ProductionPageProps = {
  params: Promise<{ locale: string }>;
};

/**
 * /[locale]/dashboard/production — Production analysis page.
 *
 * Server shell: sets locale, validates route, wraps in AppShell with the
 * correct sidebar section highlighted. All data access and rendering
 * is delegated to ProductionClient (client component, reads Zustand store).
 */
export default async function ProductionPage({
  params,
}: ProductionPageProps): Promise<React.JSX.Element> {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <AppShell locale={locale as Locale} currentSection="production">
      <ProductionClient />
    </AppShell>
  );
}
