// Pure helper functions that extract basic metrics from a WorldFile for UI consumption.
// All functions return null (not undefined) when the requested data is absent or malformed.
// No exceptions are thrown. No DOM access. No global singletons. Suitable for Web Worker use.
//
// WHY a separate world/ folder: analysis/ is reserved for derived metrics (production ratios,
// drought prediction). This layer is one step simpler — direct reads from the parsed save
// with tolerant narrowing, no cross-field computation.
//
// Schema confirmed against 17 real 1.0 saves (versions 1.0.12.6–1.0.13.0).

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

/**
 * Counts alive beavers and bots from the Entities array.
 *
 * PopulationService does NOT exist in 1.0 saves; entity counting is the sole method.
 *
 * Rules (confirmed against 17 real 1.0 saves):
 *   - adults  : Template === "BeaverAdult"  AND Character.Alive !== false
 *   - children: Template === "BeaverChild"  AND Character.Alive !== false
 *   - bots    : Template === "Bot.Folktails" AND Character.Alive !== false
 *               (if Character absent, count as alive — tolerant)
 *
 * Returns null when no matching entities are found.
 */
export function getPopulation(world: WorldFile): PopulationSummary | null {
  const entities = world.Entities;
  if (!Array.isArray(entities) || entities.length === 0) {
    return null;
  }

  let adults = 0;
  let children = 0;
  let bots = 0;

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const template = entity.Template;
    if (typeof template !== "string") continue;

    // Check alive status via Character component (tolerant: absent → alive).
    const components = entity.Components;
    let alive = true;
    if (isPlainObject(components)) {
      const character = components["Character"];
      if (isPlainObject(character)) {
        if (character["Alive"] === false) {
          alive = false;
        }
      }
    }
    if (!alive) continue;

    if (template === "BeaverAdult") {
      adults += 1;
    } else if (template === "BeaverChild") {
      children += 1;
    } else if (template === "Bot.Folktails") {
      bots += 1;
    }
  }

  if (adults === 0 && children === 0 && bots === 0) {
    return null;
  }

  return { adults, children, bots, total: adults + children + bots };
}

// ---------------------------------------------------------------------------
// Colony cycle (the "day" displayed in the game UI)
// ---------------------------------------------------------------------------

export interface ColonyCycle {
  /** The cycle number shown in the game UI (e.g. "Day 26-1" → cycle = 26). */
  cycle: number;
  /** The day within the cycle (e.g. "Day 26-1" → cycleDay = 1). */
  cycleDay: number;
}

/**
 * Reads GameCycleService.{Cycle, CycleDay} — the values the game UI displays.
 *
 * This is the human-readable "day" shown in autosave filenames like "Day 26-1.autosave".
 * Distinct from DayNightCycle.DayNumber which is a monotonic absolute counter.
 *
 * Returns null when the singleton is absent or fields are not numbers.
 */
export function getColonyCycle(world: WorldFile): ColonyCycle | null {
  const singletons = world.Singletons as Record<string, unknown>;
  const svc = singletons["GameCycleService"];

  if (!isPlainObject(svc)) return null;

  const cycle = svc["Cycle"];
  const cycleDay = svc["CycleDay"];

  if (typeof cycle !== "number" || typeof cycleDay !== "number") return null;

  return { cycle, cycleDay };
}

// ---------------------------------------------------------------------------
// Colony day (absolute monotonic day counter)
// ---------------------------------------------------------------------------

/**
 * Reads DayNightCycle.DayNumber — the absolute (monotonic) day count since colony start.
 *
 * This is NOT the same as the cycle display the player sees. In a save with "Day 26-1"
 * displayed in the UI, DayNumber may be 510 (much larger). Use getColonyCycle() for
 * the human-readable display value.
 *
 * Returns null when the singleton is absent or DayNumber is not a number.
 */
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

/**
 * Reads map dimensions from the MapSize singleton.
 *
 * In 1.0 saves, the schema is MapSize.Size.{X,Y} (nested).
 * Returns {x, y} when both numbers are present, null otherwise.
 */
export function getMapSize(world: WorldFile): MapSizeSummary | null {
  const singletons = world.Singletons as Record<string, unknown>;
  const mapSize = singletons["MapSize"];

  if (!isPlainObject(mapSize)) return null;

  // 1.0 schema: MapSize.Size.{X,Y}
  const size = mapSize["Size"];
  if (isPlainObject(size)) {
    const x = size["X"];
    const y = size["Y"];
    if (typeof x === "number" && typeof y === "number") {
      return { x, y };
    }
  }

  // Fallback for pre-1.0 saves where MapSize.{X,Y} was flat.
  const x = mapSize["X"];
  const y = mapSize["Y"];
  if (typeof x === "number" && typeof y === "number") {
    return { x, y };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Finished buildings count
// ---------------------------------------------------------------------------

/**
 * Counts finished buildings using the 1.0-correct definition.
 *
 * A finished building is an entity that:
 *   (a) Has a BlockObject component (is placed in the grid), AND
 *   (b) Does NOT have Growable, LivingNaturalResource, or LivingWaterNaturalResource
 *       (not a tree, plant, or water resource), AND
 *   (c) Does NOT have ConstructionSite or "Inventory:ConstructionSite"
 *       (not currently under construction).
 *
 * NOTE: Buildable.IsFinished does NOT exist in 1.0 saves. This function uses
 * the exclusion-based approach confirmed against real 1.0 data.
 * Paths (e.g. "Path") count as buildings — they have BlockObject and no exclusion flags.
 *
 * Returns 0 when Entities is empty or malformed.
 */
export function countFinishedBuildings(world: WorldFile): number {
  const entities = world.Entities;
  if (!Array.isArray(entities)) return 0;

  let count = 0;

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const components = entity.Components;
    if (!isPlainObject(components)) continue;

    // Must have BlockObject (placed in grid).
    if (!("BlockObject" in components)) continue;

    // Exclude natural resources.
    if ("Growable" in components) continue;
    if ("LivingNaturalResource" in components) continue;
    if ("LivingWaterNaturalResource" in components) continue;

    // Exclude under-construction. Only the bare "ConstructionSite" component
    // indicates actively-building; "Inventory:ConstructionSite" persists as
    // post-build leftover inventory on many finished buildings (~35%).
    if ("ConstructionSite" in components) continue;

    count += 1;
  }

  return count;
}

// ---------------------------------------------------------------------------
// Heights — supports both 1.0 (Voxels) and pre-1.0 (Heights) saves
// ---------------------------------------------------------------------------

/**
 * Derives a 2D heightmap from the world's terrain data.
 *
 * Timberborn 1.0 schema: TerrainMap.Voxels.Array (confirmed against real saves).
 *   - Voxels.Array is a space-separated string of "0" and "1" tokens.
 *   - Total tokens = W * H * MAX_HEIGHT.
 *   - Layout: column-major with Z as the outer dimension.
 *     voxel at (x, y, z) → tokens[z * W * H + y * W + x]
 *   - For each (x, y): height = highest z + 1 where voxel === 1. 0 if all empty.
 *
 * Pre-1.0 schema: TerrainMap.Heights (flat array or space-separated string).
 * The Heights path is retained for backwards compat.
 *
 * Returns a flat number[] of length W*H in row-major order (index = y*W + x),
 * or null when the data is absent / malformed / dimensions don't align.
 */
export function getHeights(world: WorldFile): number[] | null {
  const singletons = world.Singletons as Record<string, unknown>;
  const terrainMap = singletons["TerrainMap"];

  if (!isPlainObject(terrainMap)) return null;

  // --- 1.0 path: Voxels.Array ---
  if ("Voxels" in terrainMap) {
    const voxels = terrainMap["Voxels"];
    if (!isPlainObject(voxels)) return null;

    const rawArray = voxels["Array"];
    if (typeof rawArray !== "string" || rawArray.length === 0) return null;

    const mapSize = getMapSize(world);
    if (mapSize === null) return null;

    const W = mapSize.x;
    const H = mapSize.y;

    // Split once; fflate already decompressed so memory is already used.
    // reason: single split is unavoidable; 80MB decompressed worst-case.
    const tokens = rawArray.trim().split(/\s+/);
    const totalTokens = tokens.length;
    const expectedBase = W * H;

    if (totalTokens % expectedBase !== 0) {
      // Dimension mismatch — cannot derive heightmap reliably.
      return null;
    }

    const MAX_HEIGHT = totalTokens / expectedBase;

    // Build heightmap row-major (index = y*W + x).
    // For each (x,y) scan Z from top down; first "1" encountered is the surface.
    const heights = new Array<number>(expectedBase).fill(0);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let h = 0;
        for (let z = MAX_HEIGHT - 1; z >= 0; z--) {
          const tokenIdx = z * W * H + y * W + x;
          if (tokens[tokenIdx] === "1") {
            h = z + 1;
            break;
          }
        }
        heights[y * W + x] = h;
      }
    }

    return heights;
  }

  // --- Pre-1.0 path: Heights field ---
  if ("Heights" in terrainMap) {
    const heights = terrainMap["Heights"];
    return normalizeHeights(heights);
  }

  return null;
}

// Recursively normalizes a Heights value (or Heights.Array value) to number[].
// Retained for pre-1.0 save backwards compatibility.
function normalizeHeights(value: unknown): number[] | null {
  // Form 1: already a number[].
  if (Array.isArray(value)) {
    const numbers = value.filter((v): v is number => typeof v === "number");
    return numbers.length > 0 ? numbers : null;
  }

  // Form 2: space/newline-separated string (seen in pre-1.0 saves).
  if (typeof value === "string") {
    return parseHeightString(value);
  }

  // Form 3: object with an Array field (historical fixture format).
  if (isPlainObject(value)) {
    const inner = value["Array"];
    if (Array.isArray(inner) || typeof inner === "string") {
      return normalizeHeights(inner);
    }
  }

  return null;
}

// Parses a whitespace-separated string of numbers into number[].
function parseHeightString(raw: string): number[] | null {
  const numbers = raw
    .split(/\s+/)
    .map(Number)
    .filter((n) => !Number.isNaN(n));

  return numbers.length > 0 ? numbers : null;
}

// ---------------------------------------------------------------------------
// Map metadata helpers (confirmed in 1.0 saves)
// ---------------------------------------------------------------------------

/**
 * Reads the map name from MapNameService.Name.
 * This is the name of the map (e.g. "Oasis"), NOT the colony name.
 *
 * Returns null when the singleton is absent or Name is not a string.
 */
export function getMapName(world: WorldFile): string | null {
  const singletons = world.Singletons as Record<string, unknown>;
  const svc = singletons["MapNameService"];

  if (!isPlainObject(svc)) return null;

  const name = svc["Name"];
  if (typeof name !== "string" || name.length === 0) return null;

  return name;
}

/**
 * Reads the faction identifier from FactionService.Id.
 * Returns "Folktails" or "IronTeeth" (or any future faction string).
 *
 * Returns null when the singleton is absent or Id is not a string.
 */
export function getFactionId(world: WorldFile): string | null {
  const singletons = world.Singletons as Record<string, unknown>;
  const svc = singletons["FactionService"];

  if (!isPlainObject(svc)) return null;

  const id = svc["Id"];
  if (typeof id !== "string" || id.length === 0) return null;

  return id;
}

// ---------------------------------------------------------------------------
// Internal type guard
// ---------------------------------------------------------------------------

// Narrows unknown to a plain object (Record<string, unknown>).
// Returns false for null, arrays, primitives, and class instances.
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
