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
// - @/i18n/navigation: Link rendered by alive-state "Back to overview" button.
// - recharts: mocked as a precaution (DeathTimeline uses no recharts, but PostmortemClient
//   imports production/power analysis which may transitively pull recharts).
// - The postmortem analysis domain functions are NOT mocked — they run with the fake
//   WorldFile to verify the rendering path under real analysis output.
// - window.matchMedia: polyfilled so MapCanvas and power analysis do not throw.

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
// ---------------------------------------------------------------------------

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    React.createElement("a", { href }, children),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("recharts", () => {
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

import { PostmortemClient } from "@/app/[locale]/dashboard/postmortem/postmortem-client";
import { DeathTimeline } from "@/components/ui-beaverscan/death-timeline";
import { useWorldStore } from "@/stores/world-store";
import { buildFakeWorldJsonText } from "../../scripts/build-fake-timber";
import type { WorldFile } from "@/lib/timberborn/types";
import type { ParseResult } from "@/lib/timberborn/parser";
import type { DeathTimelineEvent } from "@/lib/timberborn/analysis/postmortem";
import { classifyGameVersion } from "@/lib/timberborn/parser/version";

// ---------------------------------------------------------------------------
// Minimal i18n messages — only the keys consumed by PostmortemClient.
// ---------------------------------------------------------------------------

const messages = {
  dashboard: {
    postmortem: {
      title: "Postmortem",
      subtitle: "Analysis of what went wrong in your colony.",
      alive: {
        title: "Your colony is alive",
        body: "The postmortem screen appears when your colony has perished. Keep building!",
        cta: "Back to overview",
      },
      dead: {
        title: "Your colony rests here.",
        subtitle: "Final day {finalDay} · Final population {finalPopulation}",
      },
      timeline: {
        heading: "Timeline",
        event: {
          colonyStart: "Colony founded",
          droughtStart: "Drought began",
          badtideStart: "Badtide began",
          foodDepleted: "Food depleted",
          waterDepleted: "Water depleted",
          populationCollapse: "Population collapsed",
          currentDay: "Current day",
        },
        estimatedChip: "estimated",
      },
      hypothesesHeading: "Cause of death",
      hypotheses: {
        starvation: "Starvation — food ran out",
        thirst: "Thirst — water ran out",
        badtide: "Badtide contamination",
        "power-collapse": "Power collapse across {networksInDeficit, plural, one {# network} other {# networks}}",
        "mass-leave": "Mass abandonment",
      },
      recommendationsHeading: "What you could have done differently",
      recommendations: {
        buildMoreFarms: "Build more farms or food-producing buildings to ensure a steady food supply.",
        buildWaterStorage: "Expand water storage and collection to survive longer droughts.",
        filterBadwater: "Install badwater filters near your water sources before a badtide hits.",
        addConstantPower: "Add constant power generators (Power Wheels, Engine Houses) to {networksInDeficit, plural, one {# network} other {# networks}} to avoid collapse during drought.",
        monitorWellbeing: "Monitor beaver wellbeing — unhappy colonists will leave.",
        colonyHealthy: "Your colony appears healthy. No critical issues were detected.",
      },
      shareDisabled: "Share this post-mortem →",
      shareDisabledTooltip: "Sharing coming in week 9-10",
    },
  },
  emptyState: {
    noSaveTitle: "No save loaded yet",
    noSaveBody: "Drop a .timber file on the landing page to see your colony dashboard.",
    noSaveCta: "Go to landing",
    noTerrainTitle: "No terrain data",
    noTerrainBody: "This save does not include terrain data.",
    noBuildingsTitle: "No finished buildings",
    noBuildingsBody: "No finished buildings with coordinates were found in this save.",
  },
  versionBanner: {
    outdated: "This save uses an outdated game version.",
    experimental: "This save uses a newer game version than supported.",
    unknown: "Game version not recognized.",
    ctaIssue: "Open issue on GitHub",
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderPostmortem() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <PostmortemClient />
    </NextIntlClientProvider>
  );
}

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

  if (typeof window !== "undefined" && !window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("PostmortemClient", () => {
  // --- EmptyState: no world loaded ---

  it.skipIf(!isVitest)(
    "renders EmptyState 'colony alive' title when store is idle (no world loaded)",
    () => {
      renderPostmortem();
      // PostmortemClient shows the alive.title as EmptyState title when not ready.
      expect(screen.getByText("Your colony is alive")).toBeInTheDocument();
    }
  );

  // --- Alive state: population > 0 ---

  it.skipIf(!isVitest)(
    "renders alive-state message when colony population is greater than 0",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 12, children: 3, bots: 0 },
        dayNumber: 60,
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "alive-colony.timber");

      renderPostmortem();

      // Alive state renders the alive.title heading (not inside EmptyState).
      expect(screen.getByText("Your colony is alive")).toBeInTheDocument();
      // The solemn dead.title should NOT appear.
      expect(
        screen.queryByText("Your colony rests here.")
      ).not.toBeInTheDocument();
    }
  );

  // --- Dead state: population === 0 ---

  it.skipIf(!isVitest)(
    "renders solemn h1 'Your colony rests here.' when population total is 0",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 0, children: 0, bots: 0 },
        dayNumber: 88,
        // Some buildings so analysis has data to work with.
        buildings: [
          { templateName: "Log", coordinates: { X: 0, Y: 0, Z: 0 } },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "dead-colony.timber");

      renderPostmortem();

      const heading = screen.getByRole("heading", { level: 1 });
      expect(heading).toHaveTextContent("Your colony rests here.");
    }
  );

  it.skipIf(!isVitest)(
    "renders the hypotheses (cause of death) section heading when colony is dead",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 0, children: 0, bots: 0 },
        dayNumber: 55,
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "dead-hypotheses.timber");

      renderPostmortem();

      expect(screen.getByText("Cause of death")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders the recommendations section heading when colony is dead",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 0, children: 0, bots: 0 },
        dayNumber: 42,
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "dead-recs.timber");

      renderPostmortem();

      expect(
        screen.getByText("What you could have done differently")
      ).toBeInTheDocument();
    }
  );

  // --- Share CTA disabled ---

  it.skipIf(!isVitest)(
    "renders the Share CTA button as disabled with tooltip text when colony is dead",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 0, children: 0, bots: 0 },
        dayNumber: 30,
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "dead-share-cta.timber");

      renderPostmortem();

      const shareButton = screen.getByRole("button", {
        name: /Share this post-mortem/i,
      });
      expect(shareButton).toBeDisabled();
      expect(shareButton).toHaveAttribute("title", "Sharing coming in week 9-10");
    }
  );
});

// ---------------------------------------------------------------------------
// DeathTimeline component — estimated event badge test
// ---------------------------------------------------------------------------

describe("DeathTimeline — estimated event chip", () => {
  it.skipIf(!isVitest)(
    "renders 'estimated' badge on timeline events with source='estimated'",
    () => {
      const events: DeathTimelineEvent[] = [
        {
          kind: "colonyStart",
          day: 1,
          source: "derived",
          details: {},
        },
        {
          kind: "foodDepleted",
          day: 45,
          source: "estimated",
          details: { goodId: "Bread", stock: 0 },
        },
      ];

      render(
        <NextIntlClientProvider locale="en" messages={messages}>
          <DeathTimeline events={events} />
        </NextIntlClientProvider>
      );

      // The Badge with "estimated" label should appear for the second event.
      expect(screen.getByText("estimated")).toBeInTheDocument();
    }
  );
});
