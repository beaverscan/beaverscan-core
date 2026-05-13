// Pure helper functions that extract basic metrics from a WorldFile for UI consumption.
// All functions return null (not undefined) when the requested data is absent or malformed.
// No exceptions are thrown. No DOM access. No global singletons. Suitable for Web Worker use.
//
// WHY a separate world/ folder: analysis/ is reserved for derived metrics (production ratios,
// drought prediction). This layer is one step simpler — direct reads from the parsed save
// with tolerant narrowing, no cross-field computation.

import type { WorldFile, Entity } from "../types";

// ---------------------------------------------------------------------------
// PopulationSummary
// ---------------------------------------------------------------------------

export interface PopulationSummary {
  adults: number;
  children: number;
  bots: number;
  total: number; // adults + children + bots
}

// Reads PopulationService singleton. Falls back to heuristic entity count when the
// singleton is absent or its numeric fields are missing (e.g. older save versions).
//
// Fallback heuristic: counts entities whose TemplateName starts with "Beaver".
// All such entities are counted as adults because the save does not expose a
// TemplateName distinction between adult and child beavers in confirmed fixtures.
// TODO: once real 1.0 fixtures are available, check whether adult/child TemplateName
// prefixes differ (e.g. "BeaverAdult" vs "BeaverChild" vs a single "Beaver" with a
// BeaverAdult/BeaverChild component) and refine the fallback accordingly.
export function getPopulation(world: WorldFile): PopulationSummary | null {
  // Primary path: PopulationService singleton.
  // Access via index signature so TypeScript treats the value as unknown, allowing
  // tolerant narrowing over fields that may differ across game versions.
  // reason: Singletons has [key: string]: unknown index signature; bracket access
  // gives us unknown rather than the named property type, enabling safe narrowing.
  const singletons = world.Singletons as Record<string, unknown>;
  const svc = singletons["PopulationService"];

  if (isPlainObject(svc)) {
    const adults = svc["NumberOfAdults"];
    const children = svc["NumberOfChildren"];
    const bots = svc["NumberOfBots"];

    if (
      typeof adults === "number" &&
      typeof children === "number" &&
      typeof bots === "number"
    ) {
      return {
        adults,
        children,
        bots,
        total: adults + children + bots,
      };
    }
  }

  // Fallback: heuristic entity count.
  // Counts beavers (TemplateName starts with "Beaver") and bots (starts with "Bot").
  // Adult/child distinction not available without confirmed fixture data — see TODO above.
  const entities = world.Entities;
  if (!Array.isArray(entities) || entities.length === 0) {
    return null;
  }

  let adultCount = 0;
  let botCount = 0;

  for (const entity of entities) {
    // entity is typed as Entity; use its named TemplateName field directly.
    const name = (entity as Entity).TemplateName;
    if (typeof name !== "string") continue;

    // TODO: "Beaver" prefix is a hypothesis. Confirmed TemplateName values for 1.0
    // beavers are unknown. Adjust prefix list once fixtures are available.
    if (name.startsWith("Beaver")) {
      adultCount += 1;
    } else if (name.startsWith("Bot")) {
      botCount += 1;
    }
  }

  if (adultCount === 0 && botCount === 0) {
    return null;
  }

  return {
    adults: adultCount,
    children: 0, // cannot distinguish without fixture data — see TODO above
    bots: botCount,
    total: adultCount + botCount,
  };
}

// ---------------------------------------------------------------------------
// Colony day
// ---------------------------------------------------------------------------

// Reads DayNightCycle.DayNumber.
// Returns null when the singleton is absent or DayNumber is not a number.
export function getColonyDay(world: WorldFile): number | null {
  const singletons = world.Singletons as Record<string, unknown>;
  const cycle = singletons["DayNightCycle"];

  if (!isPlainObject(cycle)) return null;

  const dayNumber = cycle["DayNumber"];
  if (typeof dayNumber !== "number") return null;

  return dayNumber;
}

// ---------------------------------------------------------------------------
// MapSizeSummary
// ---------------------------------------------------------------------------

export interface MapSizeSummary {
  x: number;
  y: number;
}

// Reads MapSize singleton. Returns {x, y} when both X and Y are numbers, null otherwise.
export function getMapSize(world: WorldFile): MapSizeSummary | null {
  const singletons = world.Singletons as Record<string, unknown>;
  const mapSize = singletons["MapSize"];

  if (!isPlainObject(mapSize)) return null;

  const x = mapSize["X"];
  const y = mapSize["Y"];

  if (typeof x !== "number" || typeof y !== "number") return null;

  return { x, y };
}

// ---------------------------------------------------------------------------
// Finished buildings count
// ---------------------------------------------------------------------------

// Counts entities that have a Buildable component with IsFinished === true.
// Returns 0 when no matches are found or the Entities array is empty/malformed.
//
// Component key "Buildable" and field "IsFinished" match docs/world-json-schema.md §2.3.
// TODO: confirm "Buildable" component key name and "IsFinished" field name against real
// 1.0 fixtures. Alternatives documented in the schema: "IsConstructed", "Finished".
export function countFinishedBuildings(world: WorldFile): number {
  const entities = world.Entities;
  if (!Array.isArray(entities)) return 0;

  let count = 0;

  for (const entity of entities) {
    // entity is typed as Entity; Components is Record<string, unknown> per entity type.
    const components = (entity as Entity).Components;
    if (!isPlainObject(components)) continue;

    const buildable = components["Buildable"];
    if (!isPlainObject(buildable)) continue;

    if (buildable["IsFinished"] === true) {
      count += 1;
    }
  }

  return count;
}

// ---------------------------------------------------------------------------
// Heights
// ---------------------------------------------------------------------------

// Normalizes TerrainMap.Heights to a number[].
//
// Accepts three serialization forms:
//   1. number[]  — returned as-is.
//   2. string    — space/newline-separated integers, parsed and NaN-filtered.
//   3. object with an Array field containing either of the above (fixture
//      charperbonaroo v20210917 uses Heights.Array as a space-separated string).
//
// Returns null when:
//   - TerrainMap singleton is absent.
//   - Heights field is absent or an unrecognized type.
//   - String form produces zero valid numbers after NaN filtering.
//
// TODO: confirm whether the string serialization ("6 6 6 ...") still appears in 1.0
// saves, or if 1.0 always uses native JSON arrays. The string form is preserved for
// regression safety until a real 1.0 fixture is available.
export function getHeights(world: WorldFile): number[] | null {
  const singletons = world.Singletons as Record<string, unknown>;
  const terrainMap = singletons["TerrainMap"];

  if (!isPlainObject(terrainMap)) return null;

  const heights = terrainMap["Heights"];
  return normalizeHeights(heights);
}

// Recursively normalizes a Heights value (or Heights.Array value) to number[].
// Exported only for unit-testing the normalization logic in isolation.
// Not part of the public API surface — callers should use getHeights.
function normalizeHeights(value: unknown): number[] | null {
  // Form 1: already a number[].
  if (Array.isArray(value)) {
    // Tolerate mixed arrays: filter to numbers only.
    const numbers = value.filter((v): v is number => typeof v === "number");
    return numbers.length > 0 ? numbers : null;
  }

  // Form 2: space/newline-separated string.
  if (typeof value === "string") {
    return parseHeightString(value);
  }

  // Form 3: object with an Array field (historical fixture format).
  if (isPlainObject(value)) {
    const inner = value["Array"];
    // Recurse once: handle inner as number[] or string. No deeper recursion needed.
    if (Array.isArray(inner) || typeof inner === "string") {
      return normalizeHeights(inner);
    }
  }

  return null;
}

// Parses a whitespace-separated string of numbers into number[].
// Returns null if no valid numbers remain after NaN filtering.
function parseHeightString(raw: string): number[] | null {
  const numbers = raw
    .split(/\s+/)
    .map(Number)
    .filter((n) => !Number.isNaN(n));

  return numbers.length > 0 ? numbers : null;
}

// ---------------------------------------------------------------------------
// Internal type guard
// ---------------------------------------------------------------------------

// Narrows unknown to a plain object (Record<string, unknown>).
// Returns false for null, arrays, primitives, and class instances with prototype
// methods we might not want to treat as plain data objects.
//
// reason: isPlainObject is the single chokepoint for all narrowing in this module;
// centralizing it avoids scattered typeof/null checks throughout.
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
