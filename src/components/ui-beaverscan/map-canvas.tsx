"use client";

/**
 * MapCanvas — D3-powered SVG map of a Timberborn save.
 *
 * Two layers:
 *   "elevation" — heatmap coloured by tile height (light green → dark brown).
 *   "buildings" — desaturated elevation base + coloured dots for finished buildings.
 *
 * D3 is used only here (and in the power-network diagram, semana 7-8).
 * No chart work; keep Recharts separate.
 *
 * Performance note: the SVG is reconstructed via D3 selections whenever world or
 * layer changes. For maps ≤64×64 this is imperceptible. For 256×256 (65k tiles)
 * it sits around 40-80ms in a 2024 laptop — acceptable for semana 3-4; a canvas
 * fallback is the plan for semana 11.
 *
 * Accessibility (a11y):
 *   - The SVG wrapper carries role="img" + aria-label — acts as a single AT node.
 *   - All D3-generated children (tiles, dots, pop-heat rects) live inside a <g>
 *     element rendered by React with aria-hidden="true". This collapses the AT tree
 *     from ~49k nodes (one per SVG element) down to 1 node (the role=img container)
 *     plus the sr-only summary table below.
 *   - The sr-only table provides an accessible text summary for all three layers:
 *       elevation — map dimensions and elevation range.
 *       buildings — building count by category.
 *       population — dwelling count and total sleepers.
 *     Screen readers can navigate the table without being flooded by tile nodes.
 */

import React, { useRef, useEffect, useMemo, useCallback, useState } from "react";
import * as d3 from "d3";
import { Map } from "lucide-react";
import { useTranslations } from "next-intl";

import type { WorldFile } from "@/lib/timberborn/parser";
import type { BuildingCategory } from "@/lib/timberborn/catalog";
import { getMapSize, getHeights } from "@/lib/timberborn/world/summary";
import { getFinishedBuildingPoints } from "@/lib/timberborn/world/buildings";
import { getDwellingPoints } from "@/lib/timberborn/world/dwelling";
import { EmptyState } from "./empty-state";

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export type MapLayer = "elevation" | "buildings" | "population";

export interface MapCanvasProps {
  world: WorldFile;
  layer: MapLayer;
  /**
   * Pixels per tile.
   * Default: auto-fit to a nominal 600px width, clamped to [2, 24].
   */
  tileSize?: number;
  /** Overrides the computed aria-label. */
  label?: string;
}

// ---------------------------------------------------------------------------
// Colour constants
// ---------------------------------------------------------------------------

/**
 * Elevation ramp: low tiles → muted green, high tiles → dark brown.
 * Chosen to match a top-down forest/mountain biome look.
 * Low   #9FB87A — light sage green (flat grassland)
 * High  #5A3E1F — dark earth brown (mountain peak)
 */
const ELEV_COLOR_LOW = "#9FB87A";
const ELEV_COLOR_HIGH = "#5A3E1F";

/**
 * Desaturated palette for elevation when used as the background of the
 * buildings layer. The same ramp but with saturation pulled down to ~15%.
 */
const ELEV_GRAY_LOW = "#B8B5AF";
const ELEV_GRAY_HIGH = "#6B6560";

/**
 * Category → CSS custom property name.
 *
 * Mapping rationale (catalog categories vs task description):
 *   housing   → --color-secondary (blue-water; beavers live near water)
 *   food      → --color-primary   (production: food processing counts as core production)
 *   wood      → --color-primary   (core production building)
 *   industry  → --color-primary   (core production building)
 *   power     → --color-warning   (energy is a shared resource, orange for attention)
 *   water     → --color-secondary (same hue as housing; water structures)
 *   logistics → --color-warning   (storage/logistics → orange)
 *   science   → --color-accent    (green; growth/progress)
 *   other     → --color-text-muted
 *   null      → semi-transparent grey (not in catalog)
 *
 * The task description uses "production/storage/decoration" which don't exist in
 * the real catalog. This mapping is the closest semantic match documented in
 * PLAN.md §11.2 (tolerant narrowing). Review when real 1.0 fixtures confirm names.
 */
const CATEGORY_COLOR_VAR: Record<BuildingCategory, string> = {
  housing: "--color-secondary",
  food: "--color-primary",
  wood: "--color-primary",
  industry: "--color-primary",
  power: "--color-warning",
  water: "--color-secondary",
  logistics: "--color-warning",
  science: "--color-accent",
  other: "--color-text-muted",
};

/** Fallback for buildings not in the catalog. */
const UNKNOWN_COLOR = "rgba(140, 130, 120, 0.5)";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Reads a CSS custom property value from the document root.
 * Falls back to the provided default when running outside a browser (SSR guard)
 * or when the variable is not defined.
 */
function cssVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return val.length > 0 ? val : fallback;
}

/**
 * Resolves the colour for a given building category.
 * Reads CSS custom properties at render time so dark-mode switches work.
 */
function colorForCategory(category: BuildingCategory | null): string {
  if (category === null) return UNKNOWN_COLOR;
  const varName = CATEGORY_COLOR_VAR[category];
  // Sensible fallbacks per category so the map is still legible without CSS vars
  const fallbacks: Record<BuildingCategory, string> = {
    housing: "#1F6F8B",
    food: "#7A4A1F",
    wood: "#7A4A1F",
    industry: "#7A4A1F",
    power: "#C2701C",
    water: "#1F6F8B",
    logistics: "#C2701C",
    science: "#3F7D3F",
    other: "#5A4F42",
  };
  return cssVar(varName, fallbacks[category]);
}

/**
 * Computes tile size in pixels to auto-fit the map within a ~600px container.
 * Clamped between 2px (very large maps) and 24px (tiny maps).
 */
function computeTileSize(mapX: number, mapY: number): number {
  const TARGET_WIDTH = 600;
  const raw = Math.floor(TARGET_WIDTH / Math.max(mapX, mapY));
  return Math.max(2, Math.min(24, raw));
}

// ---------------------------------------------------------------------------
// Category label lookup (for accessible table)
// ---------------------------------------------------------------------------

type CategoryTranslationKey =
  | "categoryHousing"
  | "categoryFood"
  | "categoryWater"
  | "categoryWood"
  | "categoryIndustry"
  | "categoryPower"
  | "categoryLogistics"
  | "categoryScience"
  | "categoryOther"
  | "categoryUnknown";

function categoryToTranslationKey(
  category: BuildingCategory | null
): CategoryTranslationKey {
  if (category === null) return "categoryUnknown";
  const map: Record<BuildingCategory, CategoryTranslationKey> = {
    housing: "categoryHousing",
    food: "categoryFood",
    water: "categoryWater",
    wood: "categoryWood",
    industry: "categoryIndustry",
    power: "categoryPower",
    logistics: "categoryLogistics",
    science: "categoryScience",
    other: "categoryOther",
  };
  return map[category];
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function MapCanvas({
  world,
  layer,
  tileSize: tileSizeProp,
  label,
}: MapCanvasProps): React.JSX.Element {
  const t = useTranslations("mapCanvas");
  const tEmpty = useTranslations("emptyState");

  const svgRef = useRef<SVGSVGElement>(null);
  // The <g> inside the SVG where D3 draws. Marked aria-hidden="true" so the
  // thousands of tile/dot elements are invisible to assistive technology.
  const drawGroupRef = useRef<SVGGElement>(null);

  const [buildingTooltip, setBuildingTooltip] = useState<{
    x: number;
    y: number;
    templateName: string;
    category: BuildingCategory | null;
  } | null>(null);

  // Pointer fine detection (for tooltip on desktop/mouse only)
  const isPointerFine =
    typeof window !== "undefined"
      ? window.matchMedia("(pointer: fine)").matches
      : false;

  // Derived data — memoised so D3 effect only reruns on real changes
  const mapSize = useMemo(() => getMapSize(world), [world]);
  const heights = useMemo(() => getHeights(world), [world]);
  const buildingPoints = useMemo(
    () => (layer === "buildings" ? getFinishedBuildingPoints(world) : []),
    [world, layer]
  );

  const dwellingPoints = useMemo(
    () => (layer === "population" ? getDwellingPoints(world) : []),
    [world, layer]
  );

  const tileSize = useMemo(() => {
    if (tileSizeProp !== undefined && tileSizeProp > 0) return tileSizeProp;
    if (mapSize === null) return 8;
    return computeTileSize(mapSize.x, mapSize.y);
  }, [tileSizeProp, mapSize]);

  // Reduced-motion preference — read once per render (changes are uncommon)
  const prefersReducedMotion =
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : true;

  // ---------------------------------------------------------------------------
  // SR-only table data — computed unconditionally (hooks rule: no early return yet).
  // These memos are inert when the layer doesn't match, returning empty collections.
  // ---------------------------------------------------------------------------

  // Building category counts (for buildings layer summary).
  // Uses Record instead of Map to avoid a name collision with d3.Map in the
  // SSR test environment where vi.mock("d3") is hoisted.
  const buildingCategoryCounts = useMemo((): Array<[BuildingCategory | null, number]> => {
    if (layer !== "buildings") return [];
    const counts: Partial<Record<string, number>> & { null?: number } = {};
    for (const bp of buildingPoints) {
      const key = bp.category ?? "__null__";
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return Object.entries(counts).map(([k, v]) => [
      k === "__null__" ? null : (k as BuildingCategory),
      v as number,
    ]);
  }, [layer, buildingPoints]);

  // Dwelling summary (for population layer summary)
  const dwellingSummary = useMemo(() => {
    if (layer !== "population") return { count: 0, totalSleepers: 0 };
    let totalSleepers = 0;
    for (const dp of dwellingPoints) totalSleepers += dp.sleepers;
    return { count: dwellingPoints.length, totalSleepers };
  }, [layer, dwellingPoints]);

  // Stable draw callback passed to useEffect.
  // NOTE: D3 selections now target the <g aria-hidden="true"> group (drawGroupRef)
  // instead of the SVG root. This keeps all generated SVG elements out of the AT
  // tree — the SVG root carries role="img" + aria-label, so ATs see exactly 1 node.
  const draw = useCallback(() => {
    if (
      svgRef.current === null ||
      drawGroupRef.current === null ||
      mapSize === null ||
      heights === null
    ) return;

    const t0 = performance.now();

    const { x: mapX, y: mapY } = mapSize;
    const svgWidth = mapX * tileSize;
    const svgHeight = mapY * tileSize;

    // Normalise elevation range; guard against flat maps (min === max)
    const minH = d3.min(heights) ?? 0;
    const maxH = d3.max(heights) ?? 1;
    const heightRange = maxH === minH ? 1 : maxH - minH;

    const useGray = layer === "buildings" || layer === "population";
    const colorLow = useGray ? ELEV_GRAY_LOW : ELEV_COLOR_LOW;
    const colorHigh = useGray ? ELEV_GRAY_HIGH : ELEV_COLOR_HIGH;

    const elevColor = d3
      .scaleSequential()
      .domain([0, 1])
      .interpolator(d3.interpolateRgb(colorLow, colorHigh));

    // Resize SVG canvas (on the SVG root, not the group).
    d3.select(svgRef.current)
      .attr("width", svgWidth)
      .attr("height", svgHeight)
      .attr("viewBox", `0 0 ${svgWidth} ${svgHeight}`);

    // All D3 drawing happens inside the aria-hidden <g> group.
    const g = d3.select(drawGroupRef.current);

    // ---------------------------------------------------------------------------
    // Elevation tiles
    // The heights array is row-major: index = tileY * mapX + tileX
    // ---------------------------------------------------------------------------
    const tileData = heights.map((h, i) => ({
      tx: i % mapX,
      ty: Math.floor(i / mapX),
      norm: (h - minH) / heightRange,
    }));

    const tiles = g
      .selectAll<SVGRectElement, (typeof tileData)[number]>("rect.tile")
      .data(tileData, (d) => `${d.tx}-${d.ty}`);

    // Enter
    const entered = tiles
      .enter()
      .append("rect")
      .attr("class", "tile")
      .attr("x", (d) => d.tx * tileSize)
      .attr("y", (d) => d.ty * tileSize)
      .attr("width", tileSize)
      .attr("height", tileSize)
      .attr("stroke", tileSize >= 4 ? "rgba(100,90,80,0.15)" : "none")
      .attr("stroke-width", tileSize >= 4 ? 0.5 : 0);

    if (prefersReducedMotion) {
      entered.attr("fill", (d) => elevColor(d.norm));
    } else {
      entered
        .attr("fill", colorLow)
        .transition()
        .duration(300)
        .attr("fill", (d) => elevColor(d.norm));
    }

    // Update (layer or tileSize changed but same tile set)
    const updated = tiles
      .attr("x", (d) => d.tx * tileSize)
      .attr("y", (d) => d.ty * tileSize)
      .attr("width", tileSize)
      .attr("height", tileSize)
      .attr("stroke", tileSize >= 4 ? "rgba(100,90,80,0.15)" : "none")
      .attr("stroke-width", tileSize >= 4 ? 0.5 : 0);

    if (prefersReducedMotion) {
      updated.attr("fill", (d) => elevColor(d.norm));
    } else {
      updated
        .transition()
        .duration(200)
        .attr("fill", (d) => elevColor(d.norm));
    }

    tiles.exit().remove();

    // ---------------------------------------------------------------------------
    // Building dots (only in "buildings" layer)
    // ---------------------------------------------------------------------------
    type BuildingPoint = (typeof buildingPoints)[number];

    const dots = g
      .selectAll<SVGCircleElement, BuildingPoint>(
        "circle.building"
      )
      .data(layer === "buildings" ? buildingPoints : [], (d) => d.entityId);

    const dotRadius = Math.max(1, tileSize * 0.35);

    // Enter
    const enteredDots = dots
      .enter()
      .append("circle")
      .attr("class", "building")
      .attr("cx", (d) => d.x * tileSize + tileSize / 2)
      .attr("cy", (d) => d.y * tileSize + tileSize / 2)
      .attr("r", dotRadius)
      .attr("fill", (d) => colorForCategory(d.category))
      .attr("stroke", "rgba(0,0,0,0.25)")
      .attr("stroke-width", Math.max(0.5, dotRadius * 0.15));

    // Update
    dots
      .attr("cx", (d) => d.x * tileSize + tileSize / 2)
      .attr("cy", (d) => d.y * tileSize + tileSize / 2)
      .attr("r", dotRadius)
      .attr("fill", (d) => colorForCategory(d.category));

    void enteredDots; // prevent unused-var

    dots.exit().remove();

    // ---------------------------------------------------------------------------
    // Population heatmap (only in "population" layer)
    // ---------------------------------------------------------------------------
    // Aggregate sleepers by tile (X, Y) from dwelling points.
    // Render as rect overlays with fill-opacity proportional to sleepers/maxSleepers.
    type PopHeatTile = { tx: number; ty: number; sleepers: number };

    const popData: PopHeatTile[] = [];

    if (layer === "population" && dwellingPoints.length > 0) {
      // Use a plain object as a tile accumulator to avoid D3's shadowed Map type
      const tileAccumulator: Record<string, number> = {};
      for (const dp of dwellingPoints) {
        const tx = dp.coords.X;
        const ty = dp.coords.Y;
        const key = `${tx}:${ty}`;
        tileAccumulator[key] = (tileAccumulator[key] ?? 0) + dp.sleepers;
      }
      for (const [key, sleepers] of Object.entries(tileAccumulator)) {
        const parts = key.split(":");
        const tx = parseInt(parts[0] ?? "0", 10);
        const ty = parseInt(parts[1] ?? "0", 10);
        popData.push({ tx, ty, sleepers });
      }
    }

    const maxSleepers = popData.length > 0
      ? Math.max(...popData.map((p) => p.sleepers))
      : 1;
    // Use accent color (colony green) for the population heatmap
    const popColor = cssVar("--color-accent", "#3F7D3F");

    const popRects = g
      .selectAll<SVGRectElement, PopHeatTile>("rect.pop-heat")
      .data(layer === "population" ? popData : [], (d) => `${d.tx}:${d.ty}`);

    popRects
      .enter()
      .append("rect")
      .attr("class", "pop-heat")
      .attr("x", (d) => d.tx * tileSize)
      .attr("y", (d) => d.ty * tileSize)
      .attr("width", tileSize)
      .attr("height", tileSize)
      .attr("fill", popColor)
      .attr("fill-opacity", (d) => 0.15 + 0.75 * (d.sleepers / maxSleepers));

    popRects
      .attr("x", (d) => d.tx * tileSize)
      .attr("y", (d) => d.ty * tileSize)
      .attr("fill", popColor)
      .attr("fill-opacity", (d) => 0.15 + 0.75 * (d.sleepers / maxSleepers));

    popRects.exit().remove();

    const elapsed = performance.now() - t0;
    // reason: debug only — not surfaced to users; kept for performance tuning (semana 11)
    console.debug(
      `[MapCanvas] draw(${layer}) ${mapX}x${mapY} in ${elapsed.toFixed(1)}ms`
    );
  }, [mapSize, heights, buildingPoints, dwellingPoints, tileSize, layer, prefersReducedMotion]);

  useEffect(() => {
    draw();
  }, [draw]);

  // ---------------------------------------------------------------------------
  // Separate effect: attach building tooltip event listeners via D3.
  // Kept separate from draw() so setState calls don't violate react-hooks/set-state-in-effect.
  useEffect(() => {
    const svg = svgRef.current;
    const drawGroup = drawGroupRef.current;
    if (svg === null || drawGroup === null || !isPointerFine || layer !== "buildings") {
      setBuildingTooltip(null);
      return;
    }

    type BuildingPoint = (typeof buildingPoints)[number];

    const selection = d3
      .select(drawGroup)
      .selectAll<SVGCircleElement, BuildingPoint>("circle.building");

    selection
      .on("mouseenter.tooltip", function (event: MouseEvent, d: BuildingPoint) {
        const rect = svg.getBoundingClientRect();
        setBuildingTooltip({
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
          templateName: d.templateName,
          category: d.category,
        });
      })
      .on("mousemove.tooltip", function (event: MouseEvent) {
        const rect = svg.getBoundingClientRect();
        setBuildingTooltip((prev) =>
          prev !== null
            ? { ...prev, x: event.clientX - rect.left, y: event.clientY - rect.top }
            : null
        );
      })
      .on("mouseleave.tooltip", function () {
        setBuildingTooltip(null);
      });

    return () => {
      selection
        .on("mouseenter.tooltip", null)
        .on("mousemove.tooltip", null)
        .on("mouseleave.tooltip", null);
      setBuildingTooltip(null);
    };
  // Re-run after draw completes (buildingPoints and layer are the relevant triggers)
  }, [buildingPoints, layer, isPointerFine]);

  // ---------------------------------------------------------------------------
  // Guard: missing terrain data
  // Early return is AFTER all hooks above (hooks rule satisfied).
  // ---------------------------------------------------------------------------
  if (heights === null || mapSize === null) {
    return (
      <EmptyState
        icon={Map}
        title={tEmpty("noTerrainTitle")}
        body={tEmpty("noTerrainBody")}
      />
    );
  }

  // ---------------------------------------------------------------------------
  // Computed aria-label
  // ---------------------------------------------------------------------------
  const ariaLabel =
    label ??
    (layer === "elevation"
      ? t("ariaLabelElevation", { x: mapSize.x, y: mapSize.y })
      : layer === "population"
      ? t("ariaLabelPopulation", { x: mapSize.x, y: mapSize.y })
      : t("ariaLabelBuildings", { x: mapSize.x, y: mapSize.y }));

  // ---------------------------------------------------------------------------
  // SR-only accessible table — rendered for all layers.
  //
  // Elevation: map dimensions + elevation range.
  // Buildings: building count by category.
  // Population: dwelling count + total sleepers.
  //
  // The table is sr-only (CSS class) and sits outside the SVG so it is always
  // accessible regardless of layer. The SVG carries role="img" + aria-label;
  // the internal <g> is aria-hidden so AT sees: [role=img] + [table.sr-only] only.
  // ---------------------------------------------------------------------------

  // Elevation range for the sr-only table (computed from heights after null guard).
  const elevMinH = d3.min(heights) ?? 0;
  const elevMaxH = d3.max(heights) ?? 1;

  const srTable = (
    <table className="sr-only">
      <caption>{ariaLabel}</caption>
      <thead>
        <tr>
          <th scope="col">{t("srColMetric")}</th>
          <th scope="col">{t("srColValue")}</th>
        </tr>
      </thead>
      <tbody>
        {/* Always show map dimensions */}
        <tr>
          <td>{t("srRowMapSize")}</td>
          <td>{mapSize.x} × {mapSize.y}</td>
        </tr>

        {/* Elevation layer: show elevation range */}
        {layer === "elevation" && (
          <>
            <tr>
              <td>{t("srRowElevMin")}</td>
              <td>{elevMinH}</td>
            </tr>
            <tr>
              <td>{t("srRowElevMax")}</td>
              <td>{elevMaxH}</td>
            </tr>
          </>
        )}

        {/* Buildings layer: total count + per-category breakdown */}
        {layer === "buildings" && (
          <>
            <tr>
              <td>{t("srRowBuildingTotal")}</td>
              <td>{buildingPoints.length}</td>
            </tr>
            {buildingCategoryCounts.map(([cat, count]) => (
              <tr key={cat ?? "unknown"}>
                <td>{t(categoryToTranslationKey(cat))}</td>
                <td>{count}</td>
              </tr>
            ))}
          </>
        )}

        {/* Population layer: dwelling count + total sleepers */}
        {layer === "population" && (
          <>
            <tr>
              <td>{t("srRowDwellings")}</td>
              <td>{dwellingSummary.count}</td>
            </tr>
            <tr>
              <td>{t("srRowSleepers")}</td>
              <td>{dwellingSummary.totalSleepers}</td>
            </tr>
          </>
        )}
      </tbody>
    </table>
  );

  return (
    <div
      style={{
        display: "inline-block",
        lineHeight: 0,
        borderRadius: "var(--radius-card)",
        overflow: "hidden",
        background: "var(--color-surface)",
        position: "relative",
      }}
    >
      {/*
       * SVG root: role="img" + aria-label.
       * ATs see this as a single image node with a descriptive label.
       * The inner <g> has aria-hidden="true" so the thousands of rect/circle
       * elements generated by D3 do NOT appear in the accessibility tree.
       * This reduces the AT node count from ~49k to 1 (plus the sr-only table).
       */}
      <svg
        ref={svgRef}
        role="img"
        aria-label={ariaLabel}
        style={{ display: "block" }}
      >
        {/*
         * aria-hidden="true" on this group hides all D3-generated children from AT.
         * D3 selections in draw() and the tooltip effect now target this <g>
         * (via drawGroupRef) instead of the SVG root directly.
         */}
        <g ref={drawGroupRef} aria-hidden="true" />
      </svg>

      {/* SR-only accessible summary — always rendered (all layers). */}
      {srTable}

      {/* Building tooltip — pointer:fine only, buildings layer */}
      {buildingTooltip !== null && isPointerFine && layer === "buildings" && (
        <div
          role="tooltip"
          style={{
            position: "absolute",
            left: buildingTooltip.x + 10,
            top: buildingTooltip.y - 8,
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-chip, 6px)",
            padding: "8px 12px",
            pointerEvents: "none",
            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
            zIndex: 10,
            maxWidth: "200px",
          }}
        >
          <p
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "var(--color-text)",
              marginBottom: "2px",
            }}
          >
            {buildingTooltip.templateName.replace(/([A-Z])/g, " $1").trim()}
          </p>
          {buildingTooltip.category !== null && (
            <p
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "0.6875rem",
                color: "var(--color-text-muted)",
              }}
            >
              {t(categoryToTranslationKey(buildingTooltip.category))}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
