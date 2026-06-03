/**
 * Locale-scoped layout.
 *
 * Responsibilities:
 *  - Set the HTML lang attribute to the active locale.
 *  - Load and provide next-intl messages via NextIntlClientProvider.
 *  - Load Google Fonts and inject CSS variable names.
 *  - Inject the anti-flash theme script (reads localStorage before hydration).
 *  - Call setRequestLocale so server components in this subtree can call
 *    getTranslations / getLocale without an explicit locale argument.
 *  - Return notFound() for locales not in the routing config (the [locale]
 *    segment acts as a catch-all and could receive arbitrary values).
 *
 * Two-layout structure (RootLayout + LocaleLayout) is intentional:
 * Next.js App Router requires a layout at app/ root. Since the locale is only
 * available as a dynamic segment, fonts and i18n must be initialized here.
 */
import type { Metadata } from "next";
import Script from "next/script";
import { Fraunces, Inter, JetBrains_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import "../globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Beaverscan — Colony Analyzer for Timberborn",
  description:
    "Upload your Timberborn save and instantly see what is happening in your colony: production balance, drought survival, power network, and more.",
};

/**
 * Inline script executed before hydration to restore the user's theme
 * preference without a flash of unstyled content. Reads
 * localStorage["beaverscan.theme"] ("system" | "light" | "dark", defaults to
 * "system") and applies data-theme="dark" to <html> when the resolved
 * preference is dark. Using dangerouslySetInnerHTML so Next.js does not escape
 * the JS string.
 */
const themeScript = `(function(){
  try {
    var stored = localStorage.getItem("beaverscan.theme");
    var preference = stored === "dark" || stored === "light" || stored === "system"
      ? stored
      : "system";
    var prefersDark =
      preference === "dark" ||
      (preference === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (prefersDark) {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  } catch (_) {}
})();`;

/** generateStaticParams tells Next.js which locale segments to pre-render. */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // Reject unknown locale values (e.g. requests that bypass the middleware).
  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  // Enable static rendering: cache the locale for this request so server
  // components in this subtree can call getTranslations() without awaiting.
  setRequestLocale(locale);

  // Load messages for the active locale (already validated above).
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      className={`${fraunces.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        {/*
          Anti-flash theme init. strategy="beforeInteractive" causes Next.js to
          inject this script into the document before any JS bundles are executed,
          eliminating the React "Encountered a script tag" console warning that
          occurs when a <script> tag is rendered as a React child. The script
          itself is unchanged: reads localStorage["beaverscan.theme"] and applies
          data-theme="dark" to <html> when the resolved preference is dark.
        */}
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
        <NextIntlClientProvider messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
