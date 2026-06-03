/**
 * /[locale]/legal — Legal Notice and Terms of Use page.
 *
 * Server component. Reads content/legal/<locale>/legal.md at request time
 * and renders it as safe HTML in a prose container (max-width 720px).
 *
 * No sidebar — same lean chrome as the landing page (header + footer).
 * Indexable: no noindex directive.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { readLegalContent } from "@/lib/content/markdown";
import { LegalPageShell } from "@/components/ui-beaverscan/legal-page-shell";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as Locale)) return {};
  const t = await getTranslations({ locale, namespace: "legal" });
  return {
    title: `${t("legal.title")} — Beaverscan`,
    description: t("legal.description"),
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LegalPage({ params }: Props): Promise<React.JSX.Element> {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "legal" });
  const htmlContent = readLegalContent(locale, "legal");

  return (
    <LegalPageShell
      locale={locale as Locale}
      title={t("legal.title")}
      lastUpdated={t("lastUpdated", { date: "2026-06-03" })}
      backToHome={t("backToHome")}
      htmlContent={htmlContent}
    />
  );
}
