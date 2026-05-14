import { setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/ui-beaverscan/app-shell";
import { PowerClient } from "./power-client";

type PowerPageProps = {
  params: Promise<{ locale: string }>;
};

/**
 * /[locale]/dashboard/power — Power network analysis page.
 *
 * Server shell: sets locale, validates route, wraps in AppShell with the
 * correct sidebar section highlighted. All data access and rendering
 * is delegated to PowerClient (client component, reads Zustand store).
 */
export default async function PowerPage({
  params,
}: PowerPageProps): Promise<React.JSX.Element> {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <AppShell locale={locale as Locale} currentSection="power">
      <PowerClient />
    </AppShell>
  );
}
