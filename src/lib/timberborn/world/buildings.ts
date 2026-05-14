// Pure helper: extracts finished building positions from a WorldFile for map rendering.
// No DOM access. No React. Suitable for use in analysis pipelines and tests.
//
// A "finished building" in 1.0 saves is defined by the absence of construction/natural-resource
// components — NOT by Buildable.IsFinished (which does not exist in 1.0 saves).
//
// Coordinate narrowing strategy (tolerant, in priority order):
//   1. Components.BlockObject.Coordinates
//   2. Components.CoordinateBlock.Coordinates
//   3. Components.PositionableBlock.Coordinates
// If none matches, the building is excluded from the result set.

import type { WorldFile, Entity } from "../types";
import type { BuildingCategory } from "../catalog";
import { getBuilding } from "../catalog";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface BuildingPoint {
  /** Entity Id from the save. Stable within a single save file. */
  entityId: string;
  /** Game prefab Template name, e.g. "LumberjackFlag.Folktails". */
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

/**
 * Returns true when this entity is a finished building per 1.0 save schema.
 *
 * Must have BlockObject AND must NOT be a natural resource or under construction.
 * Buildable.IsFinished does NOT exist in 1.0 saves — do not check it.
 */
function isFinishedBuilding1_0(components: Record<string, unknown>): boolean {
  if (!("BlockObject" in components)) return false;
  if ("Growable" in components) return false;
  if ("LivingNaturalResource" in components) return false;
  if ("LivingWaterNaturalResource" in components) return false;
  if ("ConstructionSite" in components) return false;
  // NOTE: do NOT exclude "Inventory:ConstructionSite". It persists on many
  // finished buildings as leftover construction-material inventory (≈35% of
  // built blocks in a late-game save). Only the bare "ConstructionSite"
  // component flags an actively under-construction entity.
  return true;
}

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

/**
 * Extracts all finished buildings that have resolvable grid coordinates.
 *
 * A building is included when ALL of these are true:
 *   1. isFinishedBuilding1_0() returns true (has BlockObject, no construction/natural flags)
 *   2. Coordinates can be resolved via the tolerant fallback chain
 *
 * Buildings that are finished but have no coordinates are silently excluded.
 */
export function getFinishedBuildingPoints(world: WorldFile): BuildingPoint[] {
  const entities = world.Entities;
  if (!Array.isArray(entities) || entities.length === 0) return [];

  const points: BuildingPoint[] = [];

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const components = entity.Components;

    if (!isPlainObject(components)) continue;

    if (!isFinishedBuilding1_0(components)) continue;

    // Resolve coordinates via tolerant fallback chain
    const coords = resolveCoordinates(components);
    if (coords === null) continue;

    // Catalog lookup for category (null when template is unknown)
    const catalogEntry = getBuilding(entity.Template);

    points.push({
      entityId: entity.Id,
      templateName: entity.Template,
      category: catalogEntry?.category ?? null,
      x: coords.x,
      y: coords.y,
      z: coords.z,
    });
  }

  return points;
}
