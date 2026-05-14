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
// - @/i18n/navigation: Link rendered by EmptyState navigates.
// - recharts: ResponsiveContainer relies on ResizeObserver, absent in jsdom.
// - d3, d3-force, d3-selection, d3-zoom: D3 modules use browser APIs absent in jsdom.
// - PowerNetworkGraph: entire component mocked to null — smoke test only, D3 graph
//   would crash even with d3 mocks because it manipulates real SVG DOM via refs.
// - ResizeObserver: polyfilled as a no-op so component mounts without throwing.
// - window.matchMedia: polyfilled so pointer-fine detection does not throw.
// - The power analysis domain functions are NOT mocked — they run with the fake
//   WorldFile to verify the rendering path under real analysis output.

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
  // reason: ResponsiveContainer uses ResizeObserver which is absent in jsdom.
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

// reason: D3 modules use browser APIs (SVG DOM manipulation, ResizeObserver) that
// are absent or unreliable in jsdom. Even with ResizeObserver polyfilled, the
// PowerNetworkGraph uses d3-force simulation which expects a full SVG environment.
// The whole graph component is mocked to null for this smoke test.
vi.mock("@/components/ui-beaverscan/power-network-graph", () => ({
  PowerNetworkGraph: () => null,
}));

vi.mock("d3", () => ({
  select: vi.fn(() => ({
    attr: vi.fn().mockReturnThis(),
    selectAll: vi.fn().mockReturnThis(),
    data: vi.fn().mockReturnThis(),
    enter: vi.fn().mockReturnThis(),
    append: vi.fn().mockReturnThis(),
    exit: vi.fn().mockReturnThis(),
    remove: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
    transition: vi.fn().mockReturnThis(),
    duration: vi.fn().mockReturnThis(),
    call: vi.fn().mockReturnThis(),
  })),
  scaleSequential: vi.fn(() => {
    const scale = (v: number) => `rgb(${Math.round(v * 255)},0,0)`;
    scale.domain = vi.fn().mockReturnThis();
    scale.interpolator = vi.fn().mockReturnThis();
    return scale;
  }),
  interpolateRgb: vi.fn(() => (t: number) => `rgb(${t},${t},${t})`),
  min: vi.fn((_arr: number[]) => 0),
  max: vi.fn((_arr: number[]) => 1),
  zoom: vi.fn(() => ({
    scaleExtent: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
  })),
  zoomIdentity: { x: 0, y: 0, k: 1, translate: vi.fn(), scale: vi.fn() },
}));

vi.mock("d3-force", () => ({
  forceSimulation: vi.fn(() => ({
    force: vi.fn().mockReturnThis(),
    nodes: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
    stop: vi.fn(),
    tick: vi.fn(),
    alpha: vi.fn().mockReturnThis(),
    alphaTarget: vi.fn().mockReturnThis(),
  })),
  forceLink: vi.fn(() => ({
    id: vi.fn().mockReturnThis(),
    distance: vi.fn().mockReturnThis(),
  })),
  forceManyBody: vi.fn(() => ({
    strength: vi.fn().mockReturnThis(),
  })),
  forceCenter: vi.fn(),
  forceCollide: vi.fn(() => ({
    radius: vi.fn().mockReturnThis(),
  })),
}));

vi.mock("d3-selection", () => ({
  select: vi.fn(() => ({
    attr: vi.fn().mockReturnThis(),
    call: vi.fn().mockReturnThis(),
  })),
}));

vi.mock("d3-zoom", () => ({
  zoom: vi.fn(() => ({
    scaleExtent: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
  })),
  zoomIdentity: { x: 0, y: 0, k: 1 },
}));

// ---------------------------------------------------------------------------
// Import component and store after mocks.
// ---------------------------------------------------------------------------

import { PowerClient } from "@/app/[locale]/dashboard/power/power-client";
import { useWorldStore } from "@/stores/world-store";
import { buildFakeWorldJsonText } from "../../scripts/build-fake-timber";
import type { WorldFile } from "@/lib/timberborn/types";
import type { ParseResult } from "@/lib/timberborn/parser";
import { classifyGameVersion } from "@/lib/timberborn/parser/version";

// ---------------------------------------------------------------------------
// Minimal i18n messages — only the keys consumed by PowerClient.
// ---------------------------------------------------------------------------

const messages = {
  dashboard: {
    power: {
      title: "Power",
      subtitle: "Mechanical power network analysis across your colony.",
      emptyTitle: "No power networks found",
      emptyBody: "Build a Water Wheel, Windmill, or Power Wheel to create power networks.",
      metrics: {
        totalOutput: "Total output",
        totalInput: "Total input",
        deficit: "Deficit",
        capacityUsed: "Capacity used",
      },
      networksHeading: "Networks",
      network: {
        label: "Network {index}",
        nodesCount: "{count, plural, one {# node} other {# nodes}}",
      },
      node: {
        kind: {
          "producer-constant": "Constant producer",
          "producer-variable": "Variable producer",
          consumer: "Consumer",
        },
      },
      droughtImpact: {
        title: "Drought impact",
        body: "Under a long drought, {variableCount, plural, one {# variable generator drops} other {# variable generators drop}} to 0 — net deficit of {deficitUnderDrought} hp across {networksAffected, plural, one {# network} other {# networks}}.",
      },
      networkGraph: {
        ariaSummary: "Power network graph",
      },
      chipOk: "OK",
      chipCritical: "Deficit",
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
    outdated: "This save uses an outdated game version. Some metrics may be missing.",
    experimental: "This save uses a newer game version than supported.",
    unknown: "Game version not recognized. Parsed with best-effort defaults.",
    ctaIssue: "Open issue on GitHub",
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderPower() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <PowerClient />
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

  // jsdom does not implement window.matchMedia. MapCanvas / PowerClient call it
  // to detect pointer-fine and prefers-reduced-motion. Provide a minimal stub.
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

  // ResizeObserver is absent in jsdom; some UI components call it.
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

describe("PowerClient", () => {
  // --- EmptyState: no world loaded ---

  it.skipIf(!isVitest)(
    "renders EmptyState when store is idle (no world loaded)",
    () => {
      renderPower();
      // EmptyState renders the title as an h3 — verify at least one match exists.
      const matches = screen.getAllByText("No power networks found");
      expect(matches.length).toBeGreaterThanOrEqual(1);
    }
  );

  // --- EmptyState: world loaded but no MechanicalNode entities ---

  it.skipIf(!isVitest)(
    "renders EmptyState when world has no MechanicalNode entities",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 5, children: 0, bots: 0 },
        dayNumber: 10,
        // No buildings with power field — no MechanicalNode entities.
        buildings: [
          { templateName: "Lumberjack", coordinates: { X: 0, Y: 0, Z: 0 } },
          { templateName: "GathererFlag", coordinates: { X: 1, Y: 0, Z: 0 } },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "no-power.timber");

      renderPower();

      // EmptyState renders the title as an h3; getAllByText handles duplicates.
      const matches = screen.getAllByText("No power networks found");
      expect(matches.length).toBeGreaterThanOrEqual(1);
    }
  );

  // --- Smoke: world with 2 small networks (1 generator + 1 consumer + 1 isolated generator) ---

  it.skipIf(!isVitest)(
    "renders MetricCards when world has power networks",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 8, children: 1, bots: 0 },
        dayNumber: 30,
        buildings: [
          {
            templateName: "WaterWheel",
            coordinates: { X: 0, Y: 0, Z: 0 },
            power: { output: 60, input: 0 },
          },
          {
            templateName: "LumberMill",
            coordinates: { X: 1, Y: 0, Z: 0 },
            power: { output: 0, input: 40 },
          },
          {
            templateName: "Hamsterwheel",
            coordinates: { X: 3, Y: 3, Z: 0 },
            power: { output: 30, input: 0 },
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "power-nets.timber");

      renderPower();

      expect(screen.getByText("Total output")).toBeInTheDocument();
      expect(screen.getByText("Total input")).toBeInTheDocument();
      expect(screen.getByText("Deficit")).toBeInTheDocument();
      expect(screen.getByText("Capacity used")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders the Networks section heading when power networks exist",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 15,
        buildings: [
          {
            templateName: "WaterWheel",
            coordinates: { X: 0, Y: 0, Z: 0 },
            power: { output: 60, input: 0 },
          },
          {
            templateName: "LumberMill",
            coordinates: { X: 1, Y: 0, Z: 0 },
            power: { output: 0, input: 40 },
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "power-networks-heading.timber");

      renderPower();

      expect(screen.getByText("Networks")).toBeInTheDocument();
    }
  );

  // --- DroughtImpactCard visibility ---

  it.skipIf(!isVitest)(
    "renders DroughtImpactCard section when variable producers (WaterWheel/WindMill) are present",
    () => {
      // WaterWheel is classified as producer-variable by the power analysis.
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 6, children: 0, bots: 0 },
        dayNumber: 20,
        buildings: [
          {
            templateName: "WaterWheel",
            coordinates: { X: 0, Y: 0, Z: 0 },
            power: { output: 60, input: 0 },
          },
          {
            templateName: "LumberMill",
            coordinates: { X: 1, Y: 0, Z: 0 },
            power: { output: 0, input: 40 },
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "drought-impact.timber");

      renderPower();

      // "Drought impact" appears in both the section h2 and the DroughtImpactCard title.
      // getAllByText handles duplicates; we verify at least one is present.
      const droughtMatches = screen.getAllByText("Drought impact");
      expect(droughtMatches.length).toBeGreaterThanOrEqual(1);
    }
  );

  it.skipIf(!isVitest)(
    "does not render DroughtImpactCard when only constant producers are present",
    () => {
      // PowerWheel is classified as producer-constant — no drought impact section.
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 12,
        buildings: [
          {
            templateName: "PowerWheel",
            coordinates: { X: 0, Y: 0, Z: 0 },
            power: { output: 50, input: 0 },
          },
          {
            templateName: "GearWorkshop",
            coordinates: { X: 1, Y: 0, Z: 0 },
            power: { output: 0, input: 20 },
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "no-drought-impact.timber");

      renderPower();

      // "Drought impact" heading should NOT appear when no variable producers exist.
      expect(screen.queryByText("Drought impact")).not.toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "does not render EmptyState when power networks exist",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 5, children: 0, bots: 0 },
        dayNumber: 25,
        buildings: [
          {
            templateName: "WaterWheel",
            coordinates: { X: 0, Y: 0, Z: 0 },
            power: { output: 60, input: 0 },
          },
          {
            templateName: "LumberMill",
            coordinates: { X: 1, Y: 0, Z: 0 },
            power: { output: 0, input: 40 },
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "has-power.timber");

      renderPower();

      expect(screen.queryByText("No power networks found")).not.toBeInTheDocument();
    }
  );
});
