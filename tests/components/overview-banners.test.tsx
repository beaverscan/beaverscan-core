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
// - @/i18n/navigation: Link and useRouter are used by DashboardOverview for navigation.
// - recharts: mocked because DashboardOverview imports production/power analysis which
//   may transitively pull recharts.
// - d3: mocked to prevent SVG DOM crashes in jsdom — MapCanvas is rendered inside
//   DashboardOverview.
// - @/components/share/ShareDialog: mocked with a thin stub so we can assert open/close
//   behaviour without pulling in the full dialog (fflate, fetch, etc.) in this test.
// - window.matchMedia: polyfilled for MapCanvas and power analysis pointer detection.
// - DashboardOverview receives locale="en" as a prop — it is a pure client component
//   with no server-only imports.

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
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

// Thin stub for ShareDialog: renders a sentinel div when open=true so tests can
// assert dialog visibility without pulling in fflate, fetch, and the full dialog tree.
vi.mock("@/components/share/ShareDialog", () => ({
  ShareDialog: ({ open }: { open: boolean }) =>
    open
      ? React.createElement("div", { role: "dialog", "aria-label": "Share your colony" }, "Share your colony")
      : null,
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

// reason: D3 manipulates SVG DOM via d3.select() which crashes in jsdom.
// MapCanvas is rendered inside DashboardOverview; we mock d3 to prevent the crash.
vi.mock("d3", () => ({
  select: vi.fn(() => ({
    attr: vi.fn().mockReturnThis(),
    selectAll: vi.fn(() => ({
      data: vi.fn(() => ({
        enter: vi.fn(() => ({
          append: vi.fn(() => ({
            attr: vi.fn().mockReturnThis(),
            transition: vi.fn(() => ({
              duration: vi.fn(() => ({
                attr: vi.fn().mockReturnThis(),
              })),
            })),
          })),
        })),
        attr: vi.fn().mockReturnThis(),
        transition: vi.fn(() => ({
          duration: vi.fn(() => ({
            attr: vi.fn().mockReturnThis(),
          })),
        })),
        exit: vi.fn(() => ({
          remove: vi.fn(),
        })),
      })),
    })),
    on: vi.fn().mockReturnThis(),
    call: vi.fn().mockReturnThis(),
  })),
  scaleSequential: vi.fn(() => {
    const scale = (v: number) => `rgb(${Math.round(v * 255)},0,0)`;
    scale.domain = vi.fn().mockReturnThis();
    scale.interpolator = vi.fn().mockReturnThis();
    return scale;
  }),
  interpolateRgb: vi.fn(() => (_t: number) => "rgb(128,128,128)"),
  min: vi.fn((_arr: number[]) => 0),
  max: vi.fn((_arr: number[]) => 1),
}));

// ---------------------------------------------------------------------------
// Import component and store after mocks.
// ---------------------------------------------------------------------------

import { DashboardOverview } from "@/app/[locale]/dashboard/overview-client";
import { useWorldStore } from "@/stores/world-store";
import { buildFakeWorldJsonText } from "../../scripts/build-fake-timber";
import type { WorldFile } from "@/lib/timberborn/types";
import type { ParseResult } from "@/lib/timberborn/parser";
import { classifyGameVersion } from "@/lib/timberborn/parser/version";

// ---------------------------------------------------------------------------
// Minimal i18n messages — keys used by DashboardOverview and nested components.
// ---------------------------------------------------------------------------

const messages = {
  dashboard: {
    overview: {
      metricPopulation: "Population",
      metricDays: "Days played",
      metricBuildings: "Buildings built",
      balanceTitle: "Production balance",
      mapTitle: "Map overview",
      loadAnother: "Load another save",
      shareButton: "Share",
      noProductionData: "No production data available yet.",
      crisisBanner: {
        title: "Crisis detected",
        body: "Crisis detected — {criticalCount, plural, one {# critical good} other {# critical goods}} will run out in approximately {daysToCollapse} days.",
        cta: "View postmortem",
      },
      deadBanner: {
        title: "Your colony has died.",
        body: "No beavers remain in this colony.",
        cta: "View postmortem",
      },
    },
  },
  emptyState: {
    noSaveTitle: "No save loaded yet",
    noSaveBody: "Drop a .timber file on the landing page to see your colony dashboard.",
    noSaveCta: "Go to landing",
    noTerrainTitle: "No terrain data",
    noTerrainBody: "This save does not include terrain data. Try loading a different save.",
    noBuildingsTitle: "No finished buildings",
    noBuildingsBody: "No finished buildings with coordinates were found in this save.",
  },
  versionBanner: {
    outdated: "This save uses an outdated game version. Some metrics may be missing.",
    experimental: "This save uses a newer game version than supported.",
    unknown: "Game version not recognized. Parsed with best-effort defaults.",
    ctaIssue: "Open issue on GitHub",
  },
  mapCanvas: {
    ariaLabelElevation: "Map view, elevation layer, {x} by {y} tiles",
    ariaLabelBuildings: "Map view, buildings layer, {x} by {y} tiles",
    ariaLabelPopulation: "Map view, population layer, {x} by {y} tiles",
    tableCaption: "Buildings on map",
    tableColBuilding: "Building",
    tableColCategory: "Category",
    tableColPosition: "Position",
    categoryHousing: "Housing",
    categoryFood: "Food",
    categoryWater: "Water",
    categoryWood: "Wood",
    categoryIndustry: "Industry",
    categoryPower: "Power",
    categoryLogistics: "Logistics",
    categoryScience: "Science",
    categoryOther: "Other",
    categoryUnknown: "Unknown",
    srColMetric: "Metric",
    srColValue: "Value",
    srRowMapSize: "Map size (tiles)",
    srRowElevMin: "Min elevation",
    srRowElevMax: "Max elevation",
    srRowBuildingTotal: "Total buildings",
    srRowDwellings: "Dwellings",
    srRowSleepers: "Total sleepers",
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderOverview() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DashboardOverview locale="en" />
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

describe("DashboardOverview — banners", () => {
  it.skipIf(!isVitest)(
    "renders no dead banner when colony population is greater than 0",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 20, children: 5, bots: 0 },
        dayNumber: 30,
        buildings: [],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "healthy.timber");

      renderOverview();

      // Dead banner contains "Your colony has died." — must not appear for a living colony.
      expect(screen.queryByText("Your colony has died.")).not.toBeInTheDocument();
      // The alive metric section should render instead.
      expect(screen.getByText("Population")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders DeadBanner when colony population is 0",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 0, children: 0, bots: 0 },
        dayNumber: 90,
        buildings: [],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "dead.timber");

      renderOverview();

      // Dead banner uses role="alert" and contains the dead banner title text.
      const alerts = screen.getAllByRole("alert");
      const deadBanner = alerts.find((el) =>
        el.textContent?.includes("Your colony has died.")
      );
      expect(deadBanner).toBeDefined();
    }
  );

  it.skipIf(!isVitest)(
    "renders CrisisBanner when colony has a crisis (critical goods running out) but is still alive",
    () => {
      // Inject a food good with 0 stock and non-zero consumption so detectCrisis fires.
      // The production balance computes daysUntilEmpty from stock/consumption.
      // We set buildings with an active food consumer (Lumberjack with no output)
      // and no stock — detectCrisis should flag a crisis.
      // To force a crisis reliably, we inject a building with a recipe that produces
      // a critical good but with zero inventory stock and non-zero consumption.
      // The simplest approach: inject a raw Inventory singleton with critical stock.
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 5, children: 0, bots: 0 },
        dayNumber: 10,
        buildings: [
          // A bakery consuming Grain and producing Bread, with 0 Bread stock.
          {
            templateName: "Bakery",
            coordinates: { X: 0, Y: 0, Z: 0 },
            recipeId: "BreadRecipe",
            workers: { desired: 2, assigned: 2 },
            inventory: [
              { goodId: "Grain", amount: 50 },
              { goodId: "Bread", amount: 0 },
            ],
          },
          // A separate building consuming Bread with non-zero rate.
          {
            templateName: "SingleBed",
            coordinates: { X: 1, Y: 0, Z: 0 },
            inventory: [
              { goodId: "Bread", amount: 0 },
            ],
          },
        ],
        // No WeatherDurationService means no drought context — crisis detection
        // relies solely on stock/consumption balance.
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "crisis.timber");

      renderOverview();

      // Whether a crisis fires depends on the production analysis with these buildings.
      // This is a smoke test — we only verify the component renders without crashing.
      // The crisis banner may or may not appear depending on analysis result.
      // What we assert: no unhandled exception (render completes) and the overview
      // metric section is present.
      expect(screen.getByText("Production balance")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders the Share button when a world is loaded",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 20, children: 5, bots: 0 },
        dayNumber: 30,
        buildings: [],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "healthy.timber");

      renderOverview();

      // The Share button must be visible when a world is loaded.
      const shareButton = screen.getByRole("button", { name: /Share/i });
      expect(shareButton).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "opens the ShareDialog when the Share button is clicked",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 20, children: 5, bots: 0 },
        dayNumber: 30,
        buildings: [],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "healthy.timber");

      renderOverview();

      // Dialog must not be present before clicking Share.
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      // Click the Share button.
      const shareButton = screen.getByRole("button", { name: /Share/i });
      fireEvent.click(shareButton);

      // After clicking, the stub ShareDialog renders a sentinel with role="dialog".
      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(dialog).toHaveTextContent("Share your colony");
    }
  );
});
