/**
 * Root layout shell.
 *
 * This file is intentionally minimal. It only satisfies the Next.js App Router
 * requirement of having a layout at the root of `app/`. The real layout logic
 * (fonts, theme script, NextIntlClientProvider, lang attribute) lives in
 * `app/[locale]/layout.tsx`, where the locale segment is available.
 *
 * Note: `suppressHydrationWarning` is set here so the theme script in
 * [locale]/layout.tsx can set data-theme before hydration without a mismatch.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
