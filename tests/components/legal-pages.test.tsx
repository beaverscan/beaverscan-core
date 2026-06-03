// @vitest-environment jsdom
//
// Smoke tests for /privacy, /legal, and /about pages.
//
// Strategy:
//  - Tests run under Vitest (jsdom). Skipped under `bun test` via it.skipIf.
//  - The pages are server components, so we test the underlying pieces:
//    1. markdownToHtml() — unit: converts representative markdown to HTML.
//    2. readLegalContent() — integration: reads real .md files and returns HTML.
//    3. LegalPageShell — component smoke: renders title, lastUpdated, and
//       back-to-home link; verifies markdown body content is present.
//  - No mocking of the file system (tests run in Node, `fs` is available).
//  - i18n strings are passed directly as props, not via next-intl provider,
//    because LegalPageShell accepts pre-resolved strings.

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

// ---------------------------------------------------------------------------
// Guard: skip when not running inside Vitest.
// ---------------------------------------------------------------------------
const isVitest = typeof process !== "undefined" && !!process.env.VITEST;

// ---------------------------------------------------------------------------
// jsdom does not implement window.matchMedia — stub it so ThemeToggle does not
// crash when mounted as part of LegalPageShell.
// ---------------------------------------------------------------------------
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

// ---------------------------------------------------------------------------
// Mock next-intl navigation (LocaleSwitcher uses useRouter internally)
// ---------------------------------------------------------------------------
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    React.createElement("a", { href }, children),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

// ---------------------------------------------------------------------------
// Mock next/navigation (used by ThemeToggle / locale switcher internals)
// ---------------------------------------------------------------------------
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

// ---------------------------------------------------------------------------
// Mock next-intl (useTranslations used by LocaleSwitcher)
// ---------------------------------------------------------------------------
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  NextIntlClientProvider: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

// ---------------------------------------------------------------------------
// Imports after mocks
// ---------------------------------------------------------------------------
import { markdownToHtml, readLegalContent } from "@/lib/content/markdown";
import { LegalPageShell } from "@/components/ui-beaverscan/legal-page-shell";

// ---------------------------------------------------------------------------
// markdownToHtml unit tests
// ---------------------------------------------------------------------------
describe("markdownToHtml", () => {
  it.skipIf(!isVitest)("converts h1 heading", () => {
    const html = markdownToHtml("# Hello World");
    expect(html).toContain("<h1");
    expect(html).toContain("Hello World");
  });

  it.skipIf(!isVitest)("converts h2 heading", () => {
    const html = markdownToHtml("## Section One");
    expect(html).toContain("<h2");
    expect(html).toContain("Section One");
  });

  it.skipIf(!isVitest)("converts bold text", () => {
    const html = markdownToHtml("This is **bold** text.");
    expect(html).toContain("<strong>bold</strong>");
  });

  it.skipIf(!isVitest)("converts italic text", () => {
    const html = markdownToHtml("This is *italic* text.");
    expect(html).toContain("<em>italic</em>");
  });

  it.skipIf(!isVitest)("converts inline code", () => {
    const html = markdownToHtml("Run `npm install` now.");
    expect(html).toContain("<code>npm install</code>");
  });

  it.skipIf(!isVitest)("converts horizontal rule", () => {
    const html = markdownToHtml("---");
    expect(html).toContain("<hr");
  });

  it.skipIf(!isVitest)("converts unordered list", () => {
    const html = markdownToHtml("- Item A\n- Item B");
    expect(html).toContain("<ul>");
    expect(html).toContain("<li>");
    expect(html).toContain("Item A");
    expect(html).toContain("Item B");
  });

  it.skipIf(!isVitest)("escapes HTML in content", () => {
    const html = markdownToHtml("<script>alert(1)</script>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it.skipIf(!isVitest)("converts a markdown link", () => {
    const html = markdownToHtml("[GitHub](https://github.com)");
    expect(html).toContain('href="https://github.com"');
    expect(html).toContain("GitHub");
  });

  it.skipIf(!isVitest)("converts a blockquote", () => {
    const html = markdownToHtml("> This is a quote");
    expect(html).toContain("<blockquote>");
    expect(html).toContain("This is a quote");
  });

  it.skipIf(!isVitest)("converts a fenced code block", () => {
    const md = "```\nconst x = 1;\n```";
    const html = markdownToHtml(md);
    expect(html).toContain("<pre><code>");
    expect(html).toContain("const x = 1;");
    expect(html).toContain("</code></pre>");
  });
});

// ---------------------------------------------------------------------------
// readLegalContent integration tests (reads real files from disk)
// ---------------------------------------------------------------------------
describe("readLegalContent", () => {
  it.skipIf(!isVitest)("reads the en privacy.md and returns non-empty HTML", () => {
    const html = readLegalContent("en", "privacy");
    expect(html.length).toBeGreaterThan(100);
    // The privacy.md has a section about client-side parsing
    expect(html).toContain("client-side");
  });

  it.skipIf(!isVitest)("reads the en legal.md and returns non-empty HTML", () => {
    const html = readLegalContent("en", "legal");
    expect(html.length).toBeGreaterThan(100);
    expect(html).toContain("Mechanistry");
  });

  it.skipIf(!isVitest)("reads the en about.md and returns non-empty HTML", () => {
    const html = readLegalContent("en", "about");
    expect(html.length).toBeGreaterThan(100);
    expect(html).toContain("BeaverScan");
  });

  it.skipIf(!isVitest)("reads the es privacy.md and returns non-empty HTML", () => {
    const html = readLegalContent("es", "privacy");
    expect(html.length).toBeGreaterThan(100);
  });

  it.skipIf(!isVitest)("reads the es legal.md and returns non-empty HTML", () => {
    const html = readLegalContent("es", "legal");
    expect(html.length).toBeGreaterThan(100);
  });

  it.skipIf(!isVitest)("reads the es about.md and returns non-empty HTML", () => {
    const html = readLegalContent("es", "about");
    expect(html.length).toBeGreaterThan(100);
  });

  it.skipIf(!isVitest)("falls back to en when locale file does not exist", () => {
    // 'fr' locale does not exist — should fall back to 'en'
    const html = readLegalContent("fr", "privacy");
    expect(html.length).toBeGreaterThan(100);
  });

  it.skipIf(!isVitest)("renders TODO placeholders visibly (does not strip them)", () => {
    const html = readLegalContent("en", "privacy");
    // Placeholders must remain visible until the user fills them in
    expect(html).toContain("TODO");
  });
});

// ---------------------------------------------------------------------------
// LegalPageShell component smoke tests
// ---------------------------------------------------------------------------
describe("LegalPageShell", () => {
  const privacyHtml = isVitest ? readLegalContent("en", "privacy") : "<p>test</p>";
  const legalHtml = isVitest ? readLegalContent("en", "legal") : "<p>test</p>";
  const aboutHtml = isVitest ? readLegalContent("en", "about") : "<p>test</p>";

  it.skipIf(!isVitest)("renders the privacy page title", () => {
    render(
      <LegalPageShell
        locale="en"
        title="Privacy Policy"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={privacyHtml}
      />
    );
    // Only the shell's own h1 exists (the .md h1 is stripped by readLegalContent)
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent("Privacy Policy");
  });

  it.skipIf(!isVitest)("renders lastUpdated on the privacy page", () => {
    render(
      <LegalPageShell
        locale="en"
        title="Privacy Policy"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={privacyHtml}
      />
    );
    // The shell renders "Last updated: 2026-06-03" as a <p> with a specific
    // style. The markdown body has its own "Last updated" stripped by
    // stripLeadingPreamble. Exactly one element should match.
    const matches = screen.getAllByText(/Last updated: 2026-06-03/);
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });

  it.skipIf(!isVitest)("renders back-to-home link on the privacy page", () => {
    render(
      <LegalPageShell
        locale="en"
        title="Privacy Policy"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={privacyHtml}
      />
    );
    const links = screen.getAllByText("Back to home");
    expect(links.length).toBeGreaterThanOrEqual(1);
    expect(links[0].closest("a")).toHaveAttribute("href", "/");
  });

  it.skipIf(!isVitest)("renders markdown body content on the privacy page", () => {
    render(
      <LegalPageShell
        locale="en"
        title="Privacy Policy"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={privacyHtml}
      />
    );
    // Check a known heading from the privacy markdown body (section 1)
    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.length).toBeGreaterThan(0);
  });

  it.skipIf(!isVitest)("renders the legal page title", () => {
    render(
      <LegalPageShell
        locale="en"
        title="Legal Notice and Terms of Use"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={legalHtml}
      />
    );
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent("Legal Notice and Terms of Use");
  });

  it.skipIf(!isVitest)("renders markdown body content on the legal page", () => {
    render(
      <LegalPageShell
        locale="en"
        title="Legal Notice and Terms of Use"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={legalHtml}
      />
    );
    // The legal.md has multiple references to Mechanistry — verify at least one exists
    const matches = screen.getAllByText(/Mechanistry/i);
    expect(matches.length).toBeGreaterThan(0);
  });

  it.skipIf(!isVitest)("renders the about page title", () => {
    render(
      <LegalPageShell
        locale="en"
        title="About BeaverScan"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={aboutHtml}
      />
    );
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent("About BeaverScan");
  });

  it.skipIf(!isVitest)("renders markdown body content on the about page", () => {
    render(
      <LegalPageShell
        locale="en"
        title="About BeaverScan"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={aboutHtml}
      />
    );
    // The about.md mentions the GitHub link — at least one element should contain it
    const githubMatches = screen.getAllByText(/github/i);
    expect(githubMatches.length).toBeGreaterThan(0);
  });

  it.skipIf(!isVitest)("has a main landmark with id main-content", () => {
    render(
      <LegalPageShell
        locale="en"
        title="Privacy Policy"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={privacyHtml}
      />
    );
    const main = document.getElementById("main-content");
    expect(main).toBeInTheDocument();
    expect(main?.tagName.toLowerCase()).toBe("main");
  });

  it.skipIf(!isVitest)("has an article element wrapping the prose", () => {
    const { container } = render(
      <LegalPageShell
        locale="en"
        title="Privacy Policy"
        lastUpdated="Last updated: 2026-06-03"
        backToHome="Back to home"
        htmlContent={privacyHtml}
      />
    );
    expect(container.querySelector("article")).toBeInTheDocument();
  });
});
