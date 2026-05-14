/**
 * Root layout shell.
 *
 * Returns `children` directly with NO `<html>` / `<body>` wrapper. The locale
 * segment layout (`app/[locale]/layout.tsx`) is responsible for the document
 * skeleton: <html lang>, fonts, theme script, NextIntlClientProvider.
 *
 * Why: with a dynamic `[locale]` segment, only one layout in the tree may
 * render `<html>` / `<body>`. Having both this file and `[locale]/layout.tsx`
 * render them produced nested `<html>` tags and a hydration mismatch.
 * The Next.js App Router accepts a pass-through root layout when a deeper
 * layout owns the document structure.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
