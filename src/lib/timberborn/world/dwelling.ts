// Pure helper: reads dwelling (housing) occupancy data from a WorldFile.
// No exceptions thrown. No DOM access. Suitable for use in analysis pipelines and tests.
//
// A DwellingPoint represents a housing entity that has at least one sleeper assigned.
// Entities with NumberOfSleepers === 0 are excluded (empty housing is not interesting
// for population-layer rendering).

import type { WorldFile, Entity } from "../types";
import { getCoordinates } from "./coordinates";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface DwellingPoint {
  /** Entity Id from the save. Stable within a single save file. */
  entityId: string;
  /** Game prefab Template name, e.g. "Lodge", "DoubleShower". */
  templateName: string;
  /** Grid position resolved via the tolerant coordinate fallback chain. */
  coords: { X: number; Y: number; Z: number };
  /** Number of beavers currently sleeping here (NumberOfSleepers > 0). */
  sleepers: number;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

/**
 * Extracts all entities with an occupied Dwelling component (sleepers > 0).
 *
 * An entity is included when ALL of these are true:
 *   1. Components.Dwelling.NumberOfSleepers is a number > 0.
 *   2. Coordinates can be resolved via the tolerant fallback chain.
 *
 * Entities with NumberOfSleepers === 0 (empty housing) are silently excluded.
 * Entities missing the Dwelling component or with unresolvable coordinates
 * are silently excluded without throwing.
 *
 * TODO-verify: field name "Dwelling" and "NumberOfSleepers" against real 1.0 fixtures.
 * docs/world-json-schema.md lists DwellingComponent with NumberOfSleepers and Sleepers[]
 * but the exact component key "Dwelling" is not yet confirmed against a real save.
 */
export function getDwellingPoints(world: WorldFile): DwellingPoint[] {
  const entities = world.Entities;
  if (!Array.isArray(entities) || entities.length === 0) return [];

  const points: DwellingPoint[] = [];

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const components = entity.Components;

    if (!isPlainObject(components)) continue;

    // Check Dwelling component exists and has NumberOfSleepers > 0.
    const dwelling = components["Dwelling"];
    if (!isPlainObject(dwelling)) continue;

    const sleepers = dwelling["NumberOfSleepers"];
    if (typeof sleepers !== "number" || sleepers <= 0) continue;

    // Resolve coordinates via tolerant fallback chain.
    const coords = getCoordinates(entity);
    if (coords === null) continue;

    points.push({
      entityId: entity.Id,
      templateName: entity.Template,
      coords,
      sleepers,
    });
  }

  return points;
}
