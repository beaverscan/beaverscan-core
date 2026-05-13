import type { Metadata } from "next";
import { Fraunces, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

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

/*
 * Inline script executed before hydration to restore the user's theme preference
 * without a flash of unstyled content. Reads localStorage["beaverscan.theme"]
 * ("system" | "light" | "dark", defaults to "system") and applies
 * data-theme="dark" to <html> when the resolved preference is dark.
 * Using dangerouslySetInnerHTML so Next.js does not escape the JS.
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
