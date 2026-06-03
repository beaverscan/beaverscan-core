import { setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { notFound } from "next/navigation";
import { RehydrationGate } from "./rehydration-gate";

type DashboardLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

/**
 * Layout for all /[locale]/dashboard/* routes.
 *
 * Pass-through layout: each dashboard page provides its own AppShell wrapper
 * with the appropriate currentSection prop. This avoids hardcoding "overview"
 * here and allows sidebar highlighting to reflect the active route correctly.
 *
 * Responsibilities retained: locale validation + setRequestLocale.
 *
 * Rehydration: children are wrapped in <RehydrationGate> which mounts the
 * useWorldRehydration hook. When the in-memory Zustand store is empty (status
 * 'idle'), the gate attempts to load the last session from IndexedDB before
 * revealing the page content. This makes hard-reload and deep-link navigation
 * to any /dashboard/* page recover the parsed world automatically.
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

  return <RehydrationGate>{children}</RehydrationGate>;
}
