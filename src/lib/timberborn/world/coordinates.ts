// Pure helpers for entity coordinate resolution and adjacency checks.
// No exceptions thrown. No DOM access. Suitable for use in analysis pipelines and tests.
//
// Coordinate narrowing strategy (tolerant, in priority order):
//   1. Components.BlockObject.Coordinates
//   2. Components.CoordinateBlock.Coordinates
//   3. Components.PositionableBlock.Coordinates
// Returns null if none of the three component keys yields valid {X, Y, Z} numbers.

import type { Entity } from "../types";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

/** Grid coordinates {X, Y, Z} as integer columns, rows, and elevation. */
export interface Coords {
  X: number;
  Y: number;
  Z: number;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Tries to extract {X, Y, Z} integers from a component value's Coordinates field.
 * Returns null if the component is absent or Coordinates fields are not numbers.
 */
function extractCoords(component: unknown): Coords | null {
  if (!isPlainObject(component)) return null;
  const coords = component["Coordinates"];
  if (!isPlainObject(coords)) return null;
  const X = coords["X"];
  const Y = coords["Y"];
  const Z = coords["Z"];
  if (typeof X !== "number" || typeof Y !== "number" || typeof Z !== "number") {
    return null;
  }
  return { X, Y, Z };
}

// ---------------------------------------------------------------------------
// Public functions
// ---------------------------------------------------------------------------

/**
 * Resolves grid coordinates from an entity's Components using the tolerant fallback
 * chain: BlockObject → CoordinateBlock → PositionableBlock.
 *
 * Returns null when no component in the chain yields valid {X, Y, Z} numbers.
 * Never throws.
 *
 * TODO: verify component key names against real 1.0 fixtures. "BlockObject" is the
 * primary hypothesis based on world-json-schema.md. "CoordinateBlock" and
 * "PositionableBlock" are secondary fallbacks documented in buildings.ts.
 */
export function getCoordinates(entity: Entity): Coords | null {
  const components = entity.Components;
  if (!isPlainObject(components)) return null;

  const candidates = ["BlockObject", "CoordinateBlock", "PositionableBlock"] as const;
  for (const key of candidates) {
    const result = extractCoords(components[key]);
    if (result !== null) return result;
  }
  return null;
}

/**
 * Returns true when two coordinates are strictly 6-adjacent (Manhattan distance === 1
 * on exactly one axis, the other two axes being equal).
 *
 * This models the 6-connected neighborhood in a 3D grid:
 *   (X±1, Y, Z), (X, Y±1, Z), (X, Y, Z±1)
 *
 * Decision Q-A: power network adjacency uses 6-connectivity.
 * TODO: verify with real 1.0 fixture once available.
 */
export function areAdjacent6(a: Coords, b: Coords): boolean {
  const dx = Math.abs(a.X - b.X);
  const dy = Math.abs(a.Y - b.Y);
  const dz = Math.abs(a.Z - b.Z);
  return dx + dy + dz === 1;
}
