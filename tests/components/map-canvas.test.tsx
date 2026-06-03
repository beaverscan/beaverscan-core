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
// - d3 is mocked with chained no-op stubs so MapCanvas renders in jsdom without
//   crashing on SVG DOM manipulation. D3 calls are fire-and-forget in the effect;
//   the smoke tests only verify that the React tree renders and SR content is present.
// - window.matchMedia: polyfilled so pointer:fine and prefers-reduced-motion do not throw.
// - NO tooltip tests — they depend on pointer events, too fragile for smoke.
//   SR-only summary table is verified instead (decision in task spec).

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

// reason: EmptyState (used in MapCanvas for missing terrain) navigates via Link
// from @/i18n/navigation which transitively imports next/navigation — unavailable
// in jsdom. Mock to a plain anchor so the import chain resolves without crashing.
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    React.createElement("a", { href }, children),
  useRouter: () => ({ push: vi.fn() }),
}));

// reason: D3 manipulates real SVG DOM via selections and d3.select(svgRef.current).
// jsdom's SVG support is incomplete; this causes crashes inside the draw() callback.
// Mocking d3 to return chainable no-ops lets the component mount and render its
// React tree (aria-label, sr-only table) without the D3 draw path running.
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
// Import MapCanvas and helpers after mocks.
// ---------------------------------------------------------------------------

import { MapCanvas } from "@/components/ui-beaverscan/map-canvas";
import { buildFakeWorldJsonText } from "../../scripts/build-fake-timber";
import type { WorldFile } from "@/lib/timberborn/types";

// ---------------------------------------------------------------------------
// i18n messages for mapCanvas namespace — includes new sr-only keys.
// ---------------------------------------------------------------------------

const messages = {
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
    // New sr-only keys
    srColMetric: "Metric",
    srColValue: "Value",
    srRowMapSize: "Map size (tiles)",
    srRowElevMin: "Min elevation",
    srRowElevMax: "Max elevation",
    srRowBuildingTotal: "Total buildings",
    srRowDwellings: "Dwellings",
    srRowSleepers: "Total sleepers",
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
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildWorld(opts?: Parameters<typeof buildFakeWorldJsonText>[0]): WorldFile {
  return JSON.parse(buildFakeWorldJsonText(opts)) as WorldFile;
}

function renderMap(world: WorldFile, layer: "elevation" | "buildings" | "population") {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MapCanvas world={world} layer={layer} />
    </NextIntlClientProvider>
  );
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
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

describe("MapCanvas — population layer", () => {
  it.skipIf(!isVitest)(
    "renders svg with population aria-label when layer='population'",
    () => {
      const world = buildWorld({
        mapSize: { X: 4, Y: 4 },
        // No Dwelling entities — no sleepers, nothing to paint.
        buildings: [],
      });

      renderMap(world, "population");

      const svg = screen.getByRole("img");
      expect(svg).toBeInTheDocument();
      // aria-label should reference the population layer description.
      expect(svg).toHaveAttribute(
        "aria-label",
        "Map view, population layer, 4 by 4 tiles"
      );
    }
  );

  it.skipIf(!isVitest)(
    "renders without crashing when no Dwelling entities are present (sleepers=0 case)",
    () => {
      // Map with buildings but no Dwelling component — getDwellingPoints returns [].
      // D3 receives empty popData — no pop-heat rects are drawn. Smoke: no crash.
      const world = buildWorld({
        mapSize: { X: 8, Y: 8 },
        buildings: [
          { templateName: "Lumberjack", coordinates: { X: 0, Y: 0, Z: 0 } },
          { templateName: "GathererFlag", coordinates: { X: 1, Y: 1, Z: 0 } },
        ],
      });

      // Should not throw.
      expect(() => renderMap(world, "population")).not.toThrow();
    }
  );

  it.skipIf(!isVitest)(
    "renders without crashing for multi-tile world with Dwelling entities (heatmap accumulation path)",
    () => {
      // Inject entities with Dwelling component directly via low-level entities override.
      // The accumulator in draw() sums sleepers per (tx, ty) tile — this exercises the
      // tileAccumulator grouping path (multiple entities at different coordinates).
      const world = JSON.parse(
        buildFakeWorldJsonText({
          mapSize: { X: 8, Y: 8 },
          entities: [
            {
              Id: "lodge-1",
              Template: "Lodge",
              Components: {
                // 1.0 schema: finished = has BlockObject, no ConstructionSite
                BlockObject: { Coordinates: { X: 1, Y: 1, Z: 0 } },
                Dwelling: { NumberOfSleepers: 3 },
              },
            },
            {
              Id: "lodge-2",
              Template: "Lodge",
              Components: {
                // 1.0 schema: finished = has BlockObject, no ConstructionSite
                BlockObject: { Coordinates: { X: 2, Y: 3, Z: 0 } },
                Dwelling: { NumberOfSleepers: 2 },
              },
            },
            {
              Id: "lodge-3",
              Template: "DoubleShower",
              Components: {
                // 1.0 schema: finished = has BlockObject, no ConstructionSite
                BlockObject: { Coordinates: { X: 1, Y: 1, Z: 0 } },
                Dwelling: { NumberOfSleepers: 1 },
              },
            },
          ],
        })
      ) as WorldFile;

      // Should not throw — two entities at tile (1,1) are accumulated to 4 sleepers.
      expect(() => renderMap(world, "population")).not.toThrow();

      const svg = screen.getByRole("img");
      expect(svg).toHaveAttribute("aria-label", expect.stringContaining("population"));
    }
  );
});

describe("MapCanvas — SR-only summary table", () => {
  it.skipIf(!isVitest)(
    "renders sr-only table with building entries when layer='buildings' and buildings exist",
    () => {
      const world = buildWorld({
        mapSize: { X: 4, Y: 4 },
        buildings: [
          { templateName: "Lumberjack", coordinates: { X: 0, Y: 0, Z: 0 } },
          { templateName: "GathererFlag", coordinates: { X: 1, Y: 0, Z: 0 } },
        ],
      });

      renderMap(world, "buildings");

      // The sr-only table now uses ariaLabel as caption and has a row for total buildings.
      // We verify the "Total buildings" row is present (buildings layer sr summary).
      expect(screen.getByText("Total buildings")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "sr-only table shows map size row for elevation layer",
    () => {
      const world = buildWorld({ mapSize: { X: 8, Y: 8 } });
      renderMap(world, "elevation");
      expect(screen.getByText("Map size (tiles)")).toBeInTheDocument();
      expect(screen.getByText("Min elevation")).toBeInTheDocument();
      expect(screen.getByText("Max elevation")).toBeInTheDocument();
    }
  );

  it.skipIf(!isVitest)(
    "sr-only table shows dwelling rows for population layer",
    () => {
      const world = buildWorld({ mapSize: { X: 4, Y: 4 } });
      renderMap(world, "population");
      expect(screen.getByText("Dwellings")).toBeInTheDocument();
      expect(screen.getByText("Total sleepers")).toBeInTheDocument();
    }
  );
});

describe("MapCanvas — accessibility: aria-hidden on internal SVG elements", () => {
  it.skipIf(!isVitest)(
    "SVG root has role=img and the internal draw group has aria-hidden=true",
    () => {
      const world = buildWorld({
        mapSize: { X: 4, Y: 4 },
        buildings: [
          { templateName: "Lumberjack", coordinates: { X: 0, Y: 0, Z: 0 } },
        ],
      });

      const { container } = renderMap(world, "buildings");

      // The SVG root is the accessible element — role=img with descriptive aria-label.
      const svg = screen.getByRole("img");
      expect(svg.tagName.toLowerCase()).toBe("svg");
      expect(svg).toHaveAttribute("aria-label", expect.stringContaining("buildings"));

      // The inner <g> must carry aria-hidden="true" so D3-generated children (tiles,
      // dots, pop-heat rects) are invisible to assistive technology.
      // This collapses the AT tree from ~49k nodes to 1 (role=img) + the sr-only table.
      const drawGroup = container.querySelector("svg > g");
      expect(drawGroup).not.toBeNull();
      expect(drawGroup).toHaveAttribute("aria-hidden", "true");
    }
  );

  it.skipIf(!isVitest)(
    "aria-hidden <g> is present for elevation layer",
    () => {
      const world = buildWorld({ mapSize: { X: 4, Y: 4 } });
      const { container } = renderMap(world, "elevation");

      const drawGroup = container.querySelector("svg > g");
      expect(drawGroup).not.toBeNull();
      expect(drawGroup).toHaveAttribute("aria-hidden", "true");
    }
  );

  it.skipIf(!isVitest)(
    "aria-hidden <g> is present for population layer",
    () => {
      const world = buildWorld({ mapSize: { X: 4, Y: 4 } });
      const { container } = renderMap(world, "population");

      const drawGroup = container.querySelector("svg > g");
      expect(drawGroup).not.toBeNull();
      expect(drawGroup).toHaveAttribute("aria-hidden", "true");
    }
  );
});
