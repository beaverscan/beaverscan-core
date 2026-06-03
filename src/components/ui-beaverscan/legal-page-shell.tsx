/**
 * LegalPageShell — shared chrome for /privacy, /legal, and /about.
 *
 * Renders a minimal header (wordmark + theme toggle + locale switcher),
 * a prose article with the markdown-derived HTML, and a compact footer.
 *
 * Max content width: 720px (readable line length for legal text).
 * Typography follows design-system tokens from globals.css.
 *
 * The component is a server component — it receives pre-rendered HTML from
 * the page and injects it via dangerouslySetInnerHTML. The HTML is produced
 * by readLegalContent() which runs markdownToHtml() — a server-side utility
 * that escapes all input before substitution, making XSS injection impossible
 * from the markdown source.
 *
 * Accessibility:
 *  - Single h1 per page (passed as prop, not from markdown body).
 *  - Markdown body headings start at h2 (the .md files use ## for sections).
 *  - <main id="main-content"> landmark for skip-nav.
 *  - <article> wraps the prose region.
 *  - Focus ring handled globally by the design system.
 */

import Link from "next/link";
import { BeaverGlyph } from "@/components/ui-beaverscan/beaver-glyph";
import { ThemeToggle } from "@/components/ui-beaverscan/theme-toggle";
import { LocaleSwitcher } from "@/components/ui-beaverscan/locale-switcher";
import type { Locale } from "@/i18n/routing";

type LegalPageShellProps = {
  locale: Locale;
  title: string;
  lastUpdated: string;
  backToHome: string;
  htmlContent: string;
};

export function LegalPageShell({
  locale,
  title,
  lastUpdated,
  backToHome,
  htmlContent,
}: LegalPageShellProps): React.JSX.Element {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        background: "var(--color-bg)",
      }}
    >
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 24px",
          borderBottom: "1px solid var(--color-border)",
          background: "var(--color-bg)",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <Link
          href="/"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            textDecoration: "none",
          }}
          aria-label="Beaverscan home"
        >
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
        </Link>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <LocaleSwitcher currentLocale={locale} />
          <ThemeToggle />
        </div>
      </header>

      {/* ── Main content ───────────────────────────────────────────────── */}
      <main
        id="main-content"
        style={{
          flex: 1,
          padding: "clamp(32px, 5vw, 64px) 24px",
        }}
      >
        <article
          style={{
            maxWidth: "720px",
            margin: "0 auto",
          }}
        >
          {/* Back link */}
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              fontFamily: "var(--font-sans)",
              fontSize: "0.875rem",
              color: "var(--color-primary)",
              textDecoration: "none",
              marginBottom: "32px",
            }}
          >
            <span aria-hidden>&#8592;</span>
            {backToHome}
          </Link>

          {/* Page title (h1 — one per page) */}
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(1.5rem, 4vw, 2rem)",
              fontWeight: 600,
              color: "var(--color-text)",
              lineHeight: 1.2,
              letterSpacing: "-0.02em",
              marginBottom: "8px",
            }}
          >
            {title}
          </h1>

          {/* Last updated */}
          <p
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.8125rem",
              color: "var(--color-text-muted)",
              marginBottom: "40px",
            }}
          >
            {lastUpdated}
          </p>

          {/* Prose content */}
          <div
            className="legal-prose"
            // Safe: HTML produced server-side by markdownToHtml() which escapes
            // all input before substitution. The source files are build-time
            // assets, not user input.
            dangerouslySetInnerHTML={{ __html: htmlContent }}
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "1rem",
              lineHeight: 1.75,
              color: "var(--color-text)",
            }}
          />
        </article>
      </main>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer
        style={{
          padding: "24px",
          borderTop: "1px solid var(--color-border)",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <Link
          href="/"
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.8125rem",
            color: "var(--color-text-muted)",
            textDecoration: "none",
          }}
        >
          {backToHome}
        </Link>
      </footer>

      {/* ── Prose styles (scoped via className) ────────────────────────── */}
      <style>{`
        .legal-prose h2 {
          font-family: var(--font-display);
          font-size: 1.25rem;
          font-weight: 600;
          color: var(--color-text);
          line-height: 1.3;
          margin-top: 2.5rem;
          margin-bottom: 0.75rem;
          letter-spacing: -0.01em;
        }
        .legal-prose h3 {
          font-family: var(--font-display);
          font-size: 1.0625rem;
          font-weight: 600;
          color: var(--color-text);
          line-height: 1.35;
          margin-top: 2rem;
          margin-bottom: 0.5rem;
        }
        .legal-prose h4,
        .legal-prose h5,
        .legal-prose h6 {
          font-family: var(--font-sans);
          font-size: 0.9375rem;
          font-weight: 600;
          color: var(--color-text);
          margin-top: 1.5rem;
          margin-bottom: 0.5rem;
        }
        .legal-prose p {
          margin-top: 0;
          margin-bottom: 1rem;
        }
        .legal-prose a {
          color: var(--color-primary);
          text-underline-offset: 3px;
        }
        .legal-prose a:hover {
          color: var(--color-primary-hover);
        }
        .legal-prose strong {
          font-weight: 600;
          color: var(--color-text);
        }
        .legal-prose em {
          font-style: italic;
        }
        .legal-prose code {
          font-family: var(--font-mono);
          font-size: 0.875em;
          background: var(--color-surface-elevated);
          border: 1px solid var(--color-border);
          border-radius: 4px;
          padding: 0.1em 0.35em;
        }
        .legal-prose pre {
          background: var(--color-surface);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-card);
          padding: 1rem 1.25rem;
          overflow-x: auto;
          margin-bottom: 1.25rem;
        }
        .legal-prose pre code {
          background: none;
          border: none;
          padding: 0;
          font-size: 0.875rem;
          line-height: 1.6;
        }
        .legal-prose hr {
          border: none;
          border-top: 1px solid var(--color-border);
          margin: 2rem 0;
        }
        .legal-prose ul,
        .legal-prose ol {
          padding-left: 1.5rem;
          margin-bottom: 1rem;
        }
        .legal-prose li {
          margin-bottom: 0.4rem;
        }
        .legal-prose blockquote {
          border-left: 3px solid var(--color-primary);
          padding: 0.5rem 1rem;
          margin: 1.25rem 0;
          background: var(--color-surface);
          border-radius: 0 var(--radius-chip) var(--radius-chip) 0;
          color: var(--color-text-muted);
          font-style: italic;
        }
        .legal-prose table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.9375rem;
          margin-bottom: 1.5rem;
          overflow-x: auto;
          display: block;
        }
        .legal-prose th,
        .legal-prose td {
          border: 1px solid var(--color-border);
          padding: 0.5rem 0.75rem;
          text-align: left;
          vertical-align: top;
        }
        .legal-prose th {
          background: var(--color-surface-elevated);
          font-weight: 600;
          font-size: 0.875rem;
          color: var(--color-text);
        }
        .legal-prose td {
          color: var(--color-text-muted);
        }
        @media (prefers-reduced-motion: reduce) {
          .legal-prose a {
            transition: none;
          }
        }
      `}</style>
    </div>
  );
}
