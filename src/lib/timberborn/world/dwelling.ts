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
 * Extracts all housing entities and their occupancy counts.
 *
 * CONFIRMED in 1.0 saves: the "Dwelling" component key is correct, but the component
 * is an EMPTY object {}. NumberOfSleepers does NOT exist in 1.0.
 *
 * CORRECT 1.0 APPROACH:
 *   - Housing entity: has a "Dwelling" component (presence = it's a housing entity).
 *   - Beaver/Bot: has a "Dweller" component: { Home: "<housing-entity-id>" }
 *   - Occupancy count = number of alive creatures whose Dweller.Home === housing entity ID.
 *
 * TOLERANT FALLBACK (pre-1.0 / legacy):
 *   - If Dwelling.NumberOfSleepers is a number > 0, that count is used directly.
 *     This handles saves where housing stored sleeper counts on the building entity itself.
 *
 * This function:
 *   1. Builds a Dweller index (Home entity ID → count of alive beavers/bots).
 *   2. For each entity with a "Dwelling" component:
 *      a. Tries the Dweller index (1.0 approach) first.
 *      b. Falls back to Dwelling.NumberOfSleepers (pre-1.0 legacy).
 *   3. Includes the entity only when sleeperCount > 0 and coordinates are resolvable.
 *
 * Entities with no assigned sleepers are silently excluded.
 * Entities with unresolvable coordinates are silently excluded without throwing.
 */
export function getDwellingPoints(world: WorldFile): DwellingPoint[] {
  const entities = world.Entities;
  if (!Array.isArray(entities) || entities.length === 0) return [];

  // Build Dweller index: Home entity ID → count of alive beavers/bots (1.0 approach).
  const dwellerIndex = new Map<string, number>();
  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const components = entity.Components;
    if (!isPlainObject(components)) continue;

    const dweller = components["Dweller"];
    if (!isPlainObject(dweller)) continue;

    const home = dweller["Home"];
    if (typeof home !== "string" || home.length === 0) continue;

    // Only count alive creatures (Character.Alive !== false, or Character absent = alive).
    const character = components["Character"];
    if (isPlainObject(character) && character["Alive"] === false) continue;

    dwellerIndex.set(home, (dwellerIndex.get(home) ?? 0) + 1);
  }

  // Collect housing entities with at least one sleeper.
  const points: DwellingPoint[] = [];

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const components = entity.Components;

    if (!isPlainObject(components)) continue;

    // Presence of "Dwelling" key marks this entity as housing.
    if (!("Dwelling" in components)) continue;

    // 1.0 approach: count from Dweller cross-reference index.
    let sleeperCount = dwellerIndex.get(entity.Id) ?? 0;

    // Pre-1.0 fallback: use NumberOfSleepers on the Dwelling component if available.
    if (sleeperCount === 0) {
      const dwelling = components["Dwelling"];
      if (isPlainObject(dwelling)) {
        const nos = dwelling["NumberOfSleepers"];
        if (typeof nos === "number" && nos > 0) {
          sleeperCount = nos;
        }
      }
    }

    if (sleeperCount <= 0) continue;

    // Resolve coordinates via tolerant fallback chain.
    const coords = getCoordinates(entity);
    if (coords === null) continue;

    points.push({
      entityId: entity.Id,
      templateName: entity.Template,
      coords,
      sleepers: sleeperCount,
    });
  }

  return points;
}
