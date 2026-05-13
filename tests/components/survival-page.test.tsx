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
// - The drought and production analysis domain functions are NOT mocked —
//   they run with the fake WorldFile to verify the rendering path under real
//   analysis output.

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
// recharts: StockTimelineChart uses ResponsiveContainer which calls
//           ResizeObserver. Absent in jsdom — stub to a plain div.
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

import { SurvivalClient } from "@/app/[locale]/dashboard/survival/survival-client";
import { useWorldStore } from "@/stores/world-store";
import { buildFakeWorldJsonText } from "../../scripts/build-fake-timber";
import type { WorldFile } from "@/lib/timberborn/types";
import type { ParseResult } from "@/lib/timberborn/parser";
import { classifyGameVersion } from "@/lib/timberborn/parser/version";

// ---------------------------------------------------------------------------
// Minimal i18n messages — only the keys consumed by SurvivalClient.
// ---------------------------------------------------------------------------

const messages = {
  dashboard: {
    survival: {
      title: "Survival",
      empty: {
        title: "No save loaded yet",
        body: "Drop a .timber file on the landing page to see survival projections.",
        cta: "Go to landing",
      },
      gauge: {
        aria: "Colony survival margin",
      },
      scenarios: {
        short: "Short drought",
        long: "Long drought",
        badtide: "Badtide",
      },
      scenarioLength: "days",
      water: "Water",
      food: "Food",
      needed: "Needed",
      current: "Current stock",
      margin: "Margin",
      collapseDay: "Collapse day",
      collapseSafe: "Safe",
      timelineTitle: "30-day projection",
      timelineAxisDay: "Day",
      timelineAxisStock: "Stock",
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

function renderSurvival() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <SurvivalClient />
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

  // jsdom does not implement window.matchMedia. StockTimelineChart calls it to
  // detect prefers-reduced-motion. Provide a minimal stub so the component does
  // not throw before recharts is reached (recharts itself is already mocked).
  if (typeof window !== "undefined" && !window.matchMedia) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (_query: string) => ({
        matches: false,
        media: _query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
  }
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("SurvivalClient", () => {
  // --- EmptyState ---

  it.skipIf(!isVitest)(
    "renders EmptyState with the i18n title when store is idle",
    () => {
      renderSurvival();
      expect(screen.getByText("No save loaded yet")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders EmptyState body text when store is idle",
    () => {
      renderSurvival();
      expect(
        screen.getByText(
          "Drop a .timber file on the landing page to see survival projections."
        )
      ).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders EmptyState CTA link pointing to / when store is idle",
    () => {
      renderSurvival();
      const link = screen.getByRole("link", { name: "Go to landing" });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute("href", "/");
    }
  );

  // --- Smoke render with world loaded ---

  it.skipIf(!isVitest)(
    "renders page title 'Survival' when a world is loaded",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 10, children: 2, bots: 0 },
        dayNumber: 55,
        weather: {
          isDrought: false,
          isBadtide: false,
          cycleDayNumber: 3,
          cycleLength: 12,
          droughtDuration: 4,
        },
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "test.timber");

      renderSurvival();

      // The page h1 contains "Survival" alongside the Droplets icon.
      // Use getAllByText to handle the case where the text appears in the
      // heading and potentially in other elements (e.g. sidebar, section labels).
      const matches = screen.getAllByText("Survival");
      const heading = matches.find(
        (el) => el.tagName === "H1" || el.closest("h1") !== null
      );
      expect(heading).toBeDefined();
    }
  );

  it.skipIf(!isVitest)(
    "renders scenario card headings (Short drought, Long drought, Badtide) when world is loaded",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 8, children: 1, bots: 0 },
        dayNumber: 30,
        weather: {
          isDrought: false,
          cycleLength: 14,
          droughtDuration: 5,
        },
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "test.timber");

      renderSurvival();

      // All 3 scenario cards should be present (scenario titles contain the kind label).
      expect(screen.getByText(/Short drought/)).toBeInTheDocument();
      expect(screen.getByText(/Long drought/)).toBeInTheDocument();
      expect(screen.getByText(/Badtide/)).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders the 30-day stock projection section title when world is loaded",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 6, children: 0, bots: 0 },
        dayNumber: 20,
        weather: {
          isDrought: false,
          cycleLength: 10,
          droughtDuration: 3,
        },
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "test.timber");

      renderSurvival();

      expect(screen.getByText("30-day projection")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "does not render EmptyState when a world is loaded",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 12, children: 3, bots: 0 },
        dayNumber: 75,
        weather: {
          isDrought: true,
          cycleDayNumber: 2,
          cycleLength: 12,
          droughtDuration: 4,
        },
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "test.timber");

      renderSurvival();

      expect(screen.queryByText("No save loaded yet")).not.toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders Water and Food section labels in scenario cards",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 5, children: 0, bots: 0 },
        dayNumber: 40,
        weather: { isDrought: false, cycleLength: 10, droughtDuration: 3 },
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "test.timber");

      renderSurvival();

      // Multiple Water and Food labels appear — one per scenario card.
      const waterLabels = screen.getAllByText("Water");
      const foodLabels = screen.getAllByText("Food");
      expect(waterLabels.length).toBeGreaterThanOrEqual(3);
      expect(foodLabels.length).toBeGreaterThanOrEqual(3);
    }
  );
});
