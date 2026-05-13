import { setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { AppShell } from "@/components/ui-beaverscan/app-shell";
import { notFound } from "next/navigation";

type DashboardLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

/**
 * Layout for all /[locale]/dashboard/* routes.
 *
 * Wraps the content in AppShell which provides the 240px fixed sidebar on
 * desktop and the hamburger + Sheet drawer on mobile.
 */
export default async function DashboardLayout({
  children,
  params,
}: DashboardLayoutProps): Promise<React.JSX.Element> {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <AppShell locale={locale as Locale} currentSection="overview">
      {children}
    </AppShell>
  );
}
