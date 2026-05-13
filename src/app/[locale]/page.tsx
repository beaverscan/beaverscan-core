/**
 * Landing page — /[locale]/
 *
 * Server component. Chrome is its own (no AppShell/sidebar).
 * Structure: header → hero (H1 + subhead + DropZone) → three pillars → footer.
 */

import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { BarChart3, CloudRain, Share2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { BeaverGlyph } from "@/components/ui-beaverscan/beaver-glyph";
import { ThemeToggle } from "@/components/ui-beaverscan/theme-toggle";
import { LocaleSwitcher } from "@/components/ui-beaverscan/locale-switcher";
import { DropZone } from "@/components/ui-beaverscan/drop-zone";
import type { Locale } from "@/i18n/routing";

type LandingPageProps = {
  params: Promise<{ locale: string }>;
};

export default async function LandingPage({
  params,
}: LandingPageProps): Promise<React.JSX.Element> {
  const { locale } = await params;
  setRequestLocale(locale);

  return <LandingContent locale={locale as Locale} />;
}

// ---------------------------------------------------------------------------
// LandingContent — separate component so server i18n hooks work without
// marking the whole page "use client". DropZone is a client component and is
// imported directly; Next.js will correctly split the bundle.
// ---------------------------------------------------------------------------

function LandingContent({ locale }: { locale: Locale }): React.JSX.Element {
  const tHero = useTranslations("hero");
  const tLanding = useTranslations("landing");
  const tFooter = useTranslations("footer");

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        background: "var(--color-bg)",
      }}
    >
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 24px",
          background: "transparent",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        {/* Wordmark left */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <BeaverGlyph
            size={22}
            className="text-[var(--color-primary)]"
            title="Beaverscan"
          />
          <span
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 600,
              fontSize: "1.125rem",
              color: "var(--color-text)",
              letterSpacing: "-0.01em",
            }}
          >
            Beaverscan
          </span>
        </div>

        {/* Controls right */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <LocaleSwitcher currentLocale={locale} />
          <ThemeToggle />
        </div>
      </header>

      {/* ── Hero ───────────────────────────────────────────────────────────── */}
      <main
        id="main-content"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <section
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            padding: "clamp(40px, 8vw, 96px) 24px clamp(48px, 6vw, 80px)",
            width: "100%",
            maxWidth: "800px",
            margin: "0 auto",
          }}
        >
          {/* H1 */}
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(1.875rem, 5vw, 3.25rem)",
              lineHeight: 1.15,
              fontWeight: 600,
              color: "var(--color-text)",
              marginBottom: "20px",
              letterSpacing: "-0.02em",
              maxWidth: "640px",
            }}
          >
            {tHero("title")}
          </h1>

          {/* Subhead */}
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "clamp(1rem, 2vw, 1.125rem)",
              lineHeight: 1.6,
              color: "var(--color-text-muted)",
              maxWidth: "560px",
              marginBottom: "40px",
            }}
          >
            {tHero("subhead")}
          </p>

          {/* DropZone — 60% width on desktop, full width mobile */}
          <div
            style={{
              width: "100%",
              maxWidth: "600px",
              marginBottom: "24px",
            }}
          >
            <DropZone />
          </div>

          {/* Secondary CTA */}
          <Link
            href="/s/example"
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "0.9375rem",
              color: "var(--color-primary)",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
              fontWeight: 500,
            }}
          >
            {tHero("ctaSecondary")}
          </Link>
        </section>

        {/* ── Three pillars ─────────────────────────────────────────────── */}
        <section
          aria-label="Features"
          style={{
            width: "100%",
            maxWidth: "1120px",
            margin: "0 auto",
            padding: "0 24px clamp(48px, 6vw, 80px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: "24px",
            }}
          >
            <PillarCard
              icon={BarChart3}
              title={tLanding("pillars.bottleneck.title")}
              body={tLanding("pillars.bottleneck.body")}
            />
            <PillarCard
              icon={CloudRain}
              title={tLanding("pillars.drought.title")}
              body={tLanding("pillars.drought.body")}
            />
            <PillarCard
              icon={Share2}
              title={tLanding("pillars.share.title")}
              body={tLanding("pillars.share.body")}
            />
          </div>
        </section>
      </main>

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <footer
        style={{
          padding: "32px 24px",
          borderTop: "1px solid var(--color-border)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "12px",
        }}
      >
        {/* Disclaimer */}
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.8125rem",
            fontWeight: 600,
            color: "var(--color-text-muted)",
            textAlign: "center",
            maxWidth: "560px",
          }}
        >
          {tFooter("disclaimer")}
        </p>

        {/* Footer nav */}
        <nav aria-label="Footer links">
          <ul
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "4px 8px",
              listStyle: "none",
              padding: 0,
              margin: 0,
            }}
          >
            <FooterLink href="/privacy" label={tFooter("privacy")} />
            <FooterSeparator />
            <FooterLink href="/legal" label={tFooter("legal")} />
            <FooterSeparator />
            <FooterLink href="/about" label={tFooter("about")} />
            <FooterSeparator />
            <FooterLink
              href="https://github.com/dinacode/beaverscan-core"
              label={tFooter("repo")}
              external
            />
          </ul>
        </nav>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// PillarCard
// ---------------------------------------------------------------------------

function PillarCard({
  icon: Icon,
  title,
  body,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
}): React.JSX.Element {
  return (
    <div
      style={{
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-card)",
        padding: "28px 24px",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
      }}
    >
      <Icon
        size={36}
        strokeWidth={1.5}
        aria-hidden
        style={{ color: "var(--color-primary)" }}
      />
      <h3
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "1.125rem",
          fontWeight: 600,
          color: "var(--color-text)",
          lineHeight: 1.3,
        }}
      >
        {title}
      </h3>
      <p
        style={{
          fontFamily: "var(--font-sans)",
          fontSize: "0.9375rem",
          lineHeight: 1.6,
          color: "var(--color-text-muted)",
        }}
      >
        {body}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// FooterLink / FooterSeparator
// ---------------------------------------------------------------------------

function FooterLink({
  href,
  label,
  external = false,
}: {
  href: string;
  label: string;
  external?: boolean;
}): React.JSX.Element {
  const sharedStyle: React.CSSProperties = {
    fontFamily: "var(--font-sans)",
    fontSize: "0.8125rem",
    color: "var(--color-text-muted)",
    textDecoration: "none",
  };

  if (external) {
    return (
      <li>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          style={sharedStyle}
        >
          {label}
        </a>
      </li>
    );
  }

  return (
    <li>
      <a href={href} style={sharedStyle}>
        {label}
      </a>
    </li>
  );
}

function FooterSeparator(): React.JSX.Element {
  return (
    <li
      aria-hidden
      style={{
        fontFamily: "var(--font-sans)",
        fontSize: "0.8125rem",
        color: "var(--color-border)",
        userSelect: "none",
      }}
    >
      ·
    </li>
  );
}
