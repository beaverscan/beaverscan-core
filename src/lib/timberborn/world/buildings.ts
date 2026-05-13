// Pure helper: extracts finished building positions from a WorldFile for map rendering.
// No DOM access. No React. Suitable for use in analysis pipelines and tests.
//
// Coordinate narrowing strategy (tolerant, in priority order):
//   1. Components.BlockObject.Coordinates
//   2. Components.CoordinateBlock.Coordinates
//   3. Components.PositionableBlock.Coordinates
// If none matches, the building is excluded from the result set.
// This is intentionally narrower than countFinishedBuildings(), which does not
// require coordinates. The discrepancy is documented — callers that need a raw
// count should use countFinishedBuildings(); callers rendering a map use this.

import type { WorldFile, Entity } from "../types";
import type { BuildingCategory } from "../catalog";
import { getBuilding } from "../catalog";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface BuildingPoint {
  /** Entity Id from the save. Stable within a single save file. */
  entityId: string;
  /** Game prefab TemplateName, e.g. "LumberjackFlag". */
  templateName: string;
  /**
   * BuildingCategory from the catalog, or null when the template is not in the
   * catalog (unknown building, mod content, or future game version entity).
   */
  category: BuildingCategory | null;
  /** Grid X position (column, 0-based). */
  x: number;
  /** Grid Y position (row, 0-based). */
  y: number;
  /** Elevation (Z axis, tile height). */
  z: number;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Narrows an unknown value to a plain object (not null, not array).
 * Mirrors the same guard used in summary.ts — kept local to avoid a shared
 * import that would couple this module to the internal helpers.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Tries to extract {X, Y, Z} integers from a component value.
 * Returns null if the component is absent or its Coordinates field is malformed.
 */
function extractCoordinates(
  component: unknown
): { x: number; y: number; z: number } | null {
  if (!isPlainObject(component)) return null;
  const coords = component["Coordinates"];
  if (!isPlainObject(coords)) return null;
  const x = coords["X"];
  const y = coords["Y"];
  const z = coords["Z"];
  if (typeof x !== "number" || typeof y !== "number" || typeof z !== "number") {
    return null;
  }
  return { x, y, z };
}

/**
 * Resolves coordinates from an entity's Components using the tolerant fallback
 * chain: BlockObject → CoordinateBlock → PositionableBlock.
 * Returns null if none of the three component keys yields valid coordinates.
 */
function resolveCoordinates(
  components: Record<string, unknown>
): { x: number; y: number; z: number } | null {
  const candidates = ["BlockObject", "CoordinateBlock", "PositionableBlock"] as const;
  for (const key of candidates) {
    const result = extractCoordinates(components[key]);
    if (result !== null) return result;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

/**
 * Extracts all finished buildings that have resolvable grid coordinates.
 *
 * A building is included when ALL of these are true:
 *   1. Components.Buildable.IsFinished === true
 *   2. Coordinates can be resolved via the tolerant fallback chain
 *
 * Buildings that are finished but have no coordinates (e.g. beavers, flags,
 * loose resources) are silently excluded. This differs from countFinishedBuildings()
 * which counts all finished entities regardless of coordinate availability.
 */
export function getFinishedBuildingPoints(world: WorldFile): BuildingPoint[] {
  const entities = world.Entities;
  if (!Array.isArray(entities) || entities.length === 0) return [];

  const points: BuildingPoint[] = [];

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const components = entity.Components;

    if (!isPlainObject(components)) continue;

    // Check Buildable.IsFinished
    const buildable = components["Buildable"];
    if (!isPlainObject(buildable)) continue;
    if (buildable["IsFinished"] !== true) continue;

    // Resolve coordinates via tolerant fallback chain
    const coords = resolveCoordinates(components);
    if (coords === null) continue;

    // Catalog lookup for category (null when template is unknown)
    const catalogEntry = getBuilding(entity.TemplateName);

    points.push({
      entityId: entity.Id,
      templateName: entity.TemplateName,
      category: catalogEntry?.category ?? null,
      x: coords.x,
      y: coords.y,
      z: coords.z,
    });
  }

  return points;
}
