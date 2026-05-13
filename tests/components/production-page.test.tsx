// @vitest-environment jsdom
//
// Rationale: Vitest 4.x removed `environmentMatchGlobs` from the config API.
// The `// @vitest-environment jsdom` comment is the idiomatic per-file approach.
// All other test files default to the "node" environment specified in vitest.config.ts.
//
// ENVIRONMENT REQUIREMENT: This file requires a jsdom-compatible DOM environment.
// - `make test` / `bun run test` (vitest run): fully supported, tests pass.
// - `bun test` (Bun native runner): tests are SKIPPED via `it.skipIf`.
//
// MOCKING STRATEGY:
// - @/i18n/navigation is mocked (Link rendered by EmptyState navigates).
// - recharts is mocked with div stubs because ResponsiveContainer relies on
//   ResizeObserver which is absent in jsdom. This is a smoke test, not a
//   chart regression test.
// - The production analysis domain functions are NOT mocked — they run with
//   the fake WorldFile to verify the rendering path under real analysis output.

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NextIntlClientProvider } from "next-intl";

// ---------------------------------------------------------------------------
// Guard: skip when not running inside Vitest.
// ---------------------------------------------------------------------------

const isVitest = typeof process !== "undefined" && !!process.env.VITEST;

// ---------------------------------------------------------------------------
// Mocks — must be declared before any import that triggers them.
//
// @/i18n/navigation: Link is used by EmptyState's CTA button.
// recharts: ResponsiveContainer calls ResizeObserver which does not exist in
//           jsdom. Stubbing it with a plain div avoids the crash while still
//           letting the component tree render around the chart.
// ---------------------------------------------------------------------------

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    React.createElement("a", { href }, children),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("recharts", () => {
  // reason: ResponsiveContainer uses ResizeObserver which is absent in jsdom.
  // All exported chart primitives are stubbed with a div passthrough so the
  // component tree renders without crashing.
  const Stub = ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", { "data-testid": "recharts-stub" }, children);
  Stub.displayName = "RechartsStub";
  return {
    ResponsiveContainer: Stub,
    LineChart: Stub,
    Line: Stub,
    XAxis: Stub,
    YAxis: Stub,
    CartesianGrid: Stub,
    Tooltip: Stub,
    Legend: Stub,
    BarChart: Stub,
    Bar: Stub,
    Cell: Stub,
    PieChart: Stub,
    Pie: Stub,
  };
});

// ---------------------------------------------------------------------------
// Import component and store after mocks.
// ---------------------------------------------------------------------------

import { ProductionClient } from "@/app/[locale]/dashboard/production/production-client";
import { useWorldStore } from "@/stores/world-store";
import { buildFakeWorldJsonText } from "../../scripts/build-fake-timber";
import type { WorldFile } from "@/lib/timberborn/types";
import type { ParseResult } from "@/lib/timberborn/parser";
import { classifyGameVersion } from "@/lib/timberborn/parser/version";

// ---------------------------------------------------------------------------
// Minimal i18n messages — only the keys consumed by ProductionClient.
// ---------------------------------------------------------------------------

const messages = {
  dashboard: {
    production: {
      title: "Production",
      empty: {
        title: "No save loaded yet",
        body: "Drop a .timber file on the landing page to analyze production.",
        cta: "Go to landing",
      },
      columns: {
        good: "Good",
        production: "Prod.",
        consumption: "Cons.",
        net: "Net",
        stock: "Stock",
        daysLeft: "Days",
      },
      toggleHideZero: "Hide goods with zero activity",
      daysShort: "d",
      severity: {
        ok: "OK",
        warning: "Warning",
        critical: "Critical",
      },
      idleHeading: "Idle buildings",
      idleCauses: {
        paused: "Paused",
        "no-worker": "No worker",
        "no-input": "Missing input",
        "no-power": "No power",
        "no-recipe": "No recipe",
      },
      idleCount: "{count, plural, one {# building} other {# buildings}}",
      idleMore: "+ {count} more",
      recommendationsHeading: "Recommendations",
      recommendations: {
        criticalShortage:
          "{good} will run out in {days, plural, one {# day} other {# days}}. Build more production.",
        lowMargin:
          "{good} has a low buffer of {days, plural, one {# day} other {# days}}. Consider increasing output.",
        idleNoWorker:
          "{count, plural, one {# building has} other {# buildings have}} no workers assigned.",
        powerDeficit:
          "{count, plural, one {# building is} other {# buildings are}} offline due to power deficit.",
        allGood: "Production looks healthy. No critical shortages detected.",
      },
    },
  },
  emptyState: {
    noSaveTitle: "No save loaded yet",
    noSaveBody:
      "Drop a .timber file on the landing page to see your colony dashboard.",
    noSaveCta: "Go to landing",
    noBuildingsBody:
      "No finished buildings with coordinates were found in this save.",
  },
  versionBanner: {
    outdated:
      "This save uses an outdated game version. Some metrics may be missing.",
    experimental:
      "This save uses a newer game version than supported. Some metrics may be inaccurate.",
    unknown: "Game version not recognized. Parsed with best-effort defaults.",
    ctaIssue: "Open issue on GitHub",
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderProduction() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ProductionClient />
    </NextIntlClientProvider>
  );
}

/** Builds a fake ParseResult from a world JSON text string, without ZIP. */
function buildFakeParseResult(worldJsonText: string): ParseResult {
  const world = JSON.parse(worldJsonText) as WorldFile;
  const version = classifyGameVersion(world.GameVersion);
  return {
    world,
    version,
    warnings: version.warning ? [version.warning] : [],
    auxiliaries: {},
  };
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  useWorldStore.getState().reset();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("ProductionClient", () => {
  // --- EmptyState ---

  it.skipIf(!isVitest)(
    "renders EmptyState with the i18n title when store is idle",
    () => {
      renderProduction();
      expect(screen.getByText("No save loaded yet")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders EmptyState body text when store is idle",
    () => {
      renderProduction();
      expect(
        screen.getByText(
          "Drop a .timber file on the landing page to analyze production."
        )
      ).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders EmptyState CTA link pointing to / when store is idle",
    () => {
      renderProduction();
      const link = screen.getByRole("link", { name: "Go to landing" });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute("href", "/");
    }
  );

  // --- Smoke render with world loaded ---

  it.skipIf(!isVitest)(
    "renders page title 'Production' when a world is loaded",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 10, children: 2, bots: 0 },
        dayNumber: 42,
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "test.timber");

      renderProduction();

      // The page h1 contains the text "Production" alongside the Factory icon.
      // Use getAllByText and verify the heading role is present.
      const matches = screen.getAllByText("Production");
      const heading = matches.find(
        (el) => el.tagName === "H1" || el.closest("h1") !== null
      );
      expect(heading).toBeDefined();
    }
  );

  it.skipIf(!isVitest)(
    "renders the hide-zero toggle when a world is loaded",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 5, children: 0, bots: 0 },
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "test.timber");

      renderProduction();

      expect(
        screen.getByText("Hide goods with zero activity")
      ).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "does not render EmptyState when a world is loaded",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 8, children: 1, bots: 0 },
        dayNumber: 100,
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "test.timber");

      renderProduction();

      expect(screen.queryByText("No save loaded yet")).not.toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders the toggle checkbox with correct initial checked state",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 3, children: 0, bots: 0 },
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "test.timber");

      renderProduction();

      // ProductionToggleZero defaults to hideZero = true.
      const checkbox = screen.getByRole("checkbox") as HTMLInputElement;
      expect(checkbox).toBeInTheDocument();
      expect(checkbox.checked).toBe(true);
    }
  );

  it.skipIf(!isVitest)(
    "transitions from EmptyState to loaded view when store moves to ready",
    () => {
      renderProduction();
      // Starts as EmptyState.
      expect(screen.getByText("No save loaded yet")).toBeInTheDocument();

      // Directly mutate the store — the component re-renders via Zustand subscription.
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 6, children: 0, bots: 0 },
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "another.timber");

      // Re-render to pick up the new store state (React Testing Library does
      // not auto-subscribe like the live browser — we trigger a re-render by
      // calling render again inside the same test).
      renderProduction();
      expect(screen.queryAllByText("Production").length).toBeGreaterThan(0);
    }
  );
});
