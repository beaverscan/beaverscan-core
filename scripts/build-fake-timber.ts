/**
 * build-fake-timber.ts
 *
 * Helper for constructing synthetic .timber buffers in tests.
 * No test logic here — only construction. Import this from test files.
 *
 * All ZIP construction uses fflate.zipSync so tests never depend on real saves.
 */

import { zipSync, strToU8 } from "fflate";

export interface FakeWorldOptions {
  gameVersion?: string;
  mapSize?: { X: number; Y: number };
  singletons?: Record<string, unknown>;
  entities?: Array<{
    Id: string;
    TemplateName: string;
    Components: Record<string, unknown>;
  }>;
  // Additional ZIP entries beyond world.json (e.g. "Thumbnail.png", "subdir/world.json").
  extraEntries?: Record<string, Uint8Array>;
  // When set, the world.json content is this literal string — bypasses all other opts.
  // Use this to produce invalid JSON or structurally broken files.
  worldJsonOverride?: string;

  // High-level helpers — these compose into the Singletons and Entities shapes.
  // They are applied BEFORE the low-level singletons/entities overrides, so the
  // low-level overrides always win when both are provided.

  /** Injects PopulationService singleton with NumberOfAdults/Children/Bots. */
  population?: { adults: number; children: number; bots: number };

  /** Injects DayNightCycle.DayNumber. */
  dayNumber?: number;

  /**
   * Injects MapSize singleton. Takes precedence over the mapSize field when both
   * are provided (mapSize only drives the default TerrainMap tile count).
   */
  mapSizeOverride?: { x: number; y: number };

  /**
   * Injects TerrainMap.Heights.
   * Accepts a number[] or a space-separated string — stored as-is so tests can
   * exercise both the array and string normalization paths in getHeights().
   */
  heights?: number[] | string;

  /**
   * Injects synthetic building entities into the Entities array.
   * Each building gets a Buildable component (IsFinished defaults to true)
   * and a BlockObject component with the given coordinates.
   * Entity IDs are auto-generated as "bld-1", "bld-2", … when not specified.
   */
  buildings?: Array<{
    templateName: string;
    finished?: boolean;
    coordinates?: { X: number; Y: number; Z: number };
  }>;
}

/**
 * Builds a minimal world.json text that satisfies the WorldFile shape.
 *
 * Heights is written as a JSON array of integers.
 * TODO: re-evaluate when we confirm whether 1.0 production saves use
 * a space-separated string (as seen in v20210917 fixtures) or a JSON array.
 * The parser currently expects array; adjust this helper if schema changes.
 */
export function buildFakeWorldJsonText(opts?: FakeWorldOptions): string {
  if (opts?.worldJsonOverride !== undefined) {
    return opts.worldJsonOverride;
  }

  const gameVersion = opts?.gameVersion ?? "1.0.13.1";
  const mapX = opts?.mapSize?.X ?? 4;
  const mapY = opts?.mapSize?.Y ?? 4;

  const tileCount = mapX * mapY;
  // Flat heights array: all tiles at elevation 1.
  const defaultHeights: number[] = Array(tileCount).fill(1);

  // Build the Heights value — high-level override takes precedence over default.
  const heightsValue: number[] | string =
    opts?.heights !== undefined ? opts.heights : defaultHeights;

  const defaultSingletons: Record<string, unknown> = {
    MapSize: { X: mapX, Y: mapY },
    TerrainMap: { Heights: heightsValue },
  };

  // Apply high-level helpers into a synthetic singletons patch.
  const syntheticSingletons: Record<string, unknown> = {};

  if (opts?.population !== undefined) {
    syntheticSingletons["PopulationService"] = {
      NumberOfAdults: opts.population.adults,
      NumberOfChildren: opts.population.children,
      NumberOfBots: opts.population.bots,
    };
  }

  if (opts?.dayNumber !== undefined) {
    syntheticSingletons["DayNightCycle"] = {
      DayNumber: opts.dayNumber,
    };
  }

  if (opts?.mapSizeOverride !== undefined) {
    // Overwrite the default MapSize with the explicit override.
    syntheticSingletons["MapSize"] = {
      X: opts.mapSizeOverride.x,
      Y: opts.mapSizeOverride.y,
    };
  }

  // Merge: default < synthetic helpers < explicit caller overrides.
  const singletons: Record<string, unknown> = {
    ...defaultSingletons,
    ...syntheticSingletons,
    ...(opts?.singletons ?? {}),
  };

  // Build synthetic building entities from the high-level helper.
  const syntheticEntities: Array<{
    Id: string;
    TemplateName: string;
    Components: Record<string, unknown>;
  }> = [];

  if (opts?.buildings !== undefined) {
    opts.buildings.forEach((bld, idx) => {
      const id = `bld-${idx + 1}`;
      const finished = bld.finished ?? true;
      const coords = bld.coordinates ?? { X: idx, Y: 0, Z: 0 };
      syntheticEntities.push({
        Id: id,
        TemplateName: bld.templateName,
        Components: {
          Buildable: { IsFinished: finished },
          BlockObject: { Coordinates: coords },
        },
      });
    });
  }

  // Explicit low-level entities override synthetic ones when provided.
  const entities =
    opts?.entities !== undefined ? opts.entities : syntheticEntities;

  const worldFile = {
    GameVersion: gameVersion,
    Singletons: singletons,
    Entities: entities,
  };

  return JSON.stringify(worldFile);
}

/**
 * Packs a world.json (from buildFakeWorldJsonText) into a ZIP buffer.
 * If extraEntries is provided, those bytes are added as additional ZIP members.
 */
export function buildFakeTimberBuffer(opts?: FakeWorldOptions): Uint8Array {
  const worldJsonText = buildFakeWorldJsonText(opts);
  const worldJsonBytes = strToU8(worldJsonText);

  const zipEntries: Record<string, Uint8Array> = {
    "world.json": worldJsonBytes,
    ...(opts?.extraEntries ?? {}),
  };

  return zipSync(zipEntries);
}

/**
 * Returns a Uint8Array that is NOT a valid ZIP.
 * Used to exercise the corrupt-zip error path in unzipTimber.
 */
export function buildCorruptZip(): Uint8Array {
  // A real ZIP starts with PK\x03\x04. These bytes start with different magic,
  // so fflate will reject them immediately.
  const bytes = new Uint8Array(64);
  bytes[0] = 0xde;
  bytes[1] = 0xad;
  bytes[2] = 0xbe;
  bytes[3] = 0xef;
  // Fill the rest with pseudo-random noise that will not form a valid ZIP structure.
  for (let i = 4; i < bytes.length; i++) {
    bytes[i] = (i * 37 + 13) % 256;
  }
  return bytes;
}

/**
 * Returns a valid ZIP that contains a world.json entry with 0 bytes of content.
 * Used to exercise the empty-world-json error path in unzipTimber.
 */
export function buildEmptyWorldJsonTimber(): Uint8Array {
  return zipSync({ "world.json": new Uint8Array(0) });
}
