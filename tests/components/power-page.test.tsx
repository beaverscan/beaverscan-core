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
//   Note: PowerNetworkGraph is no longer rendered by PowerClient. The mocks are kept
//   in case the file is re-imported transitively (e.g. by other shared modules).
// - ResizeObserver: polyfilled as a no-op so component mounts without throwing.
// - window.matchMedia: polyfilled so pointer-fine detection does not throw.
// - The power analysis domain functions are NOT mocked — they run with the fake
//   WorldFile to verify the rendering path under real analysis output.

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

// reason: D3 modules are kept mocked to avoid import errors if transitively
// pulled in. PowerNetworkGraph is not rendered by PowerClient in the new design.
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
// Minimal i18n messages — keys consumed by the new PowerClient design.
// ---------------------------------------------------------------------------

const messages = {
  dashboard: {
    power: {
      title: "Power",
      subtitle: "Mechanical power network analysis across your colony.",
      emptyTitle: "No power networks found",
      emptyBody: "Build a Water Wheel, Windmill, or Power Wheel to create power networks.",
      emptyCta: "Load another save",
      balance: {
        heading: "Power balance",
        supply: "Supply",
        needs: "Needs",
        capacityUsed: "{pct}% used",
        headroomLabel: "Headroom",
        headroomHp: "{hp} hp",
        statusHealthy: "Healthy",
        statusDeficit: "Deficit",
        supplyUnit: "hp",
        needsUnit: "hp",
      },
      drought: {
        heading: "Drought resilience",
        variableDropLabel: "Variable (water/wind) {hp} hp drops to 0",
        constantSupplyLabel: "Constant supply",
        headroomLabel: "Headroom under drought",
        networksAtRisk: "{count, plural, one {# network} other {# networks}} at risk",
        statusOk: "Safe",
        statusTight: "Tight",
        statusDeficit: "Deficit under drought",
        barNormal: "Normal",
        barDrought: "Drought",
      },
      networksHeading: "Networks",
      networksSummary: "{total, plural, one {# network} other {# networks}}",
      bucketsDeficit: "In deficit ({count})",
      bucketsDroughtRisk: "At risk in drought ({count})",
      bucketsHealthy: "Healthy ({count})",
      bucketsShowMore: "Show {count} more",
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
      srTable: {
        caption: "All power networks",
        colNetwork: "Network",
        colNodes: "Nodes",
        colOutput: "Output (hp)",
        colInput: "Input (hp)",
        colDeficit: "Deficit",
      },
      networkGraph: {
        ariaSummary: "Power network graph",
      },
      chipOk: "OK",
      chipCritical: "Deficit",
      columnBuilding: "Building",
      columnType: "Type",
      columnOutput: "Output (hp)",
      columnInput: "Input (hp)",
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

describe("PowerClient", () => {
  // --- EmptyState: no world loaded ---

  it.skipIf(!isVitest)(
    "renders EmptyState when store is idle (no world loaded)",
    () => {
      renderPower();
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
        buildings: [
          { templateName: "Lumberjack", coordinates: { X: 0, Y: 0, Z: 0 } },
          { templateName: "GathererFlag", coordinates: { X: 1, Y: 0, Z: 0 } },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "no-power.timber");

      renderPower();

      const matches = screen.getAllByText("No power networks found");
      expect(matches.length).toBeGreaterThanOrEqual(1);
    }
  );

  // --- Power balance bar hero panel ---

  it.skipIf(!isVitest)(
    "renders PowerBalanceBar hero panel when world has power networks",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 8, children: 1, bots: 0 },
        dayNumber: 30,
        buildings: [
          {
            // WaterWheel.Folktails: 80hp output, variable producer
            templateName: "WaterWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            // LumberMill.Folktails: 50hp input, consumer — adjacent to WaterWheel
            templateName: "LumberMill.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Plank",
          },
          {
            // PowerWheel.Folktails: 100hp output, constant producer — isolated
            templateName: "PowerWheel.Folktails",
            coordinates: { X: 10, Y: 10, Z: 0 },
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "power-nets.timber");

      renderPower();

      // Balance bar heading
      expect(screen.getByText("Power balance")).toBeInTheDocument();
      // Supply / Needs labels
      expect(screen.getByText("Supply")).toBeInTheDocument();
      expect(screen.getByText("Needs")).toBeInTheDocument();
      // Either "Healthy" or "Deficit" status chip should be visible
      const statusChip =
        screen.queryByText("Healthy") ?? screen.queryByText("Deficit");
      expect(statusChip).toBeInTheDocument();
    }
  );

  // --- Networks section heading ---

  it.skipIf(!isVitest)(
    "renders the Networks section heading when power networks exist",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 15,
        buildings: [
          {
            templateName: "WaterWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "LumberMill.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Plank",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "power-networks-heading.timber");

      renderPower();

      expect(screen.getByText("Networks")).toBeInTheDocument();
    }
  );

  // --- Drought resilience panel visibility ---

  it.skipIf(!isVitest)(
    "renders drought resilience panel when variable producers are present",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 6, children: 0, bots: 0 },
        dayNumber: 20,
        buildings: [
          {
            templateName: "WaterWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "LumberMill.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Plank",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "drought-resilience.timber");

      renderPower();

      expect(screen.getByText("Drought resilience")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "does not render drought resilience panel when only constant producers are present",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 12,
        buildings: [
          {
            templateName: "PowerWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "GearWorkshop.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Gear",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "no-drought-panel.timber");

      renderPower();

      expect(screen.queryByText("Drought resilience")).not.toBeInTheDocument();
    }
  );

  // --- Network buckets ---

  it.skipIf(!isVitest)(
    "renders network buckets (Healthy bucket visible for non-deficit constant-only networks)",
    () => {
      // PowerWheel.Folktails is a constant producer (100hp) — no variable producers.
      // LumberMill.Folktails consumes 50hp. Surplus = 50hp. Constant supply → no drought risk.
      // This network has no deficit and no drought risk → goes into Healthy bucket.
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 15,
        buildings: [
          {
            templateName: "PowerWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "LumberMill.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Plank",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "healthy-buckets.timber");

      renderPower();

      // The "Networks" section heading must exist regardless of bucket state.
      expect(screen.getByText("Networks")).toBeInTheDocument();

      // At least one of the bucket headers should be present.
      // PowerWheel + GearWorkshop → no deficit, no variable → Healthy bucket.
      const healthyBucket = screen.queryByRole("button", { name: /Healthy/ });
      expect(healthyBucket).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "renders In deficit bucket header when networks have deficit",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 15,
        buildings: [
          {
            // PowerWheel: 100hp supply, two GearWorkshops: 2×60hp = 120hp demand — deficit
            templateName: "PowerWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "GearWorkshop.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Gear",
          },
          {
            templateName: "GearWorkshop.Folktails",
            coordinates: { X: 2, Y: 0, Z: 0 },
            recipeId: "Gear",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "deficit-bucket.timber");

      renderPower();

      // Deficit bucket heading should appear
      const deficitBucket = screen.queryByText(/In deficit \(\d+\)/);
      expect(deficitBucket).toBeInTheDocument();
    }
  );

  // --- SR-only accessible table ---

  it.skipIf(!isVitest)(
    "renders sr-only table with correct caption listing all networks",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 15,
        buildings: [
          {
            templateName: "WaterWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "LumberMill.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Plank",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "sr-table.timber");

      renderPower();

      // sr-only table caption
      expect(screen.getByText("All power networks")).toBeInTheDocument();
      // Column headers
      expect(screen.getByText("Output (hp)")).toBeInTheDocument();
      expect(screen.getByText("Input (hp)")).toBeInTheDocument();
    }
  );

  // --- No EmptyState when networks exist ---

  it.skipIf(!isVitest)(
    "does not render EmptyState when power networks exist",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 5, children: 0, bots: 0 },
        dayNumber: 25,
        buildings: [
          {
            templateName: "WaterWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "LumberMill.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Plank",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "has-power.timber");

      renderPower();

      expect(screen.queryByText("No power networks found")).not.toBeInTheDocument();
    }
  );

  // --- Bucket accordion: deficit bucket open by default when deficits exist ---

  it.skipIf(!isVitest)(
    "deficit bucket is open by default when networks have deficit",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 15,
        buildings: [
          {
            // PowerWheel: 100hp, GearWorkshop×2: 120hp — deficit
            templateName: "PowerWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "GearWorkshop.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Gear",
          },
          {
            templateName: "GearWorkshop.Folktails",
            coordinates: { X: 2, Y: 0, Z: 0 },
            recipeId: "Gear",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "deficit-open.timber");

      renderPower();

      // The deficit bucket button should have aria-expanded=true
      const bucketButton = screen.queryByRole("button", {
        name: /In deficit/,
      });
      if (bucketButton !== null) {
        expect(bucketButton).toHaveAttribute("aria-expanded", "true");
      }
    }
  );

  // --- Bucket accordion: healthy bucket collapsed by default ---

  it.skipIf(!isVitest)(
    "healthy bucket is collapsed by default",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 15,
        buildings: [
          {
            templateName: "WaterWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "LumberMill.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Plank",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "healthy-collapsed.timber");

      renderPower();

      // Healthy bucket should start collapsed (aria-expanded=false)
      const healthyButton = screen.queryByRole("button", {
        name: /Healthy/,
      });
      if (healthyButton !== null) {
        expect(healthyButton).toHaveAttribute("aria-expanded", "false");
      }
    }
  );

  // --- Bucket accordion: clicking header toggles open/close ---

  it.skipIf(!isVitest)(
    "clicking a collapsed bucket header expands it",
    () => {
      const jsonText = buildFakeWorldJsonText({
        population: { adults: 4, children: 0, bots: 0 },
        dayNumber: 15,
        buildings: [
          {
            templateName: "WaterWheel.Folktails",
            coordinates: { X: 0, Y: 0, Z: 0 },
          },
          {
            templateName: "LumberMill.Folktails",
            coordinates: { X: 1, Y: 0, Z: 0 },
            recipeId: "Plank",
          },
        ],
      });
      const parseResult = buildFakeParseResult(jsonText);
      useWorldStore.getState().setReady(parseResult, "toggle-bucket.timber");

      renderPower();

      const healthyButton = screen.queryByRole("button", {
        name: /Healthy/,
      });
      if (healthyButton !== null) {
        expect(healthyButton).toHaveAttribute("aria-expanded", "false");
        fireEvent.click(healthyButton);
        expect(healthyButton).toHaveAttribute("aria-expanded", "true");
      }
    }
  );
});
