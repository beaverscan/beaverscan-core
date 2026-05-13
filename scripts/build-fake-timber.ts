/**
 * build-fake-timber.ts
 *
 * Helper for constructing synthetic .timber buffers in tests.
 * No test logic here — only construction. Import this from test files.
 *
 * All ZIP construction uses fflate.zipSync so tests never depend on real saves.
 */

import { zipSync, strToU8 } from "fflate";

/** Inventory item injected into the Inventory component of a building. */
export interface FakeBuildingInventoryItem {
  /** Good ID string, e.g. "Log", "Water", "Bread". */
  goodId: string;
  amount: number;
}

/** Power data for a building's MechanicalNode component. */
export interface FakeBuildingPower {
  /** Hamsterpower consumed. 0 for producers. */
  input: number;
  /** Hamsterpower produced. 0 for consumers. */
  output: number;
}

/**
 * Rich building descriptor for the high-level buildings[] helper.
 * Each field is optional — only specified fields are injected as components.
 */
export interface FakeBuildingDescriptor {
  templateName: string;
  /** Entity ID override. Auto-generated as "bld-1", "bld-2", … when omitted. */
  id?: string;
  /** Buildable.IsFinished. Defaults to true. */
  finished?: boolean;
  /** BlockObject.Coordinates. Auto-generated when omitted. */
  coordinates?: { X: number; Y: number; Z: number };
  /**
   * Manufactory.ProductionRecipeId value to inject.
   * When null or omitted, Manufactory component is NOT injected unless recipeFieldName is set.
   */
  recipeId?: string | null;
  /**
   * Field name to use for the recipe ID in the Manufactory component.
   * Defaults to "ProductionRecipeId". Pass "CurrentRecipeId" or "RecipeId" to test fallbacks.
   */
  recipeFieldName?: "ProductionRecipeId" | "CurrentRecipeId" | "RecipeId";
  /**
   * WorkplaceWorkers component.
   * - { desired, assigned: number } — both as direct numbers.
   * - { desired, assignedIds: string[] } — assigned workers as an array of entity IDs.
   */
  workers?:
    | { desired: number; assigned: number }
    | { desired: number; assignedIds: string[] };
  /**
   * Inventory.Storage items injected into the building.
   * Each item uses the nested { Good: { Id }, Amount } shape.
   */
  inventory?: FakeBuildingInventoryItem[];
  /** MechanicalNode component. When omitted, no MechanicalNode is injected. */
  power?: FakeBuildingPower;
  /** Pausable.Paused. When omitted, no Pausable component is injected. */
  paused?: boolean;
}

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
   * Injects WeatherDurationService singleton.
   * All fields are optional — only provided fields are injected.
   */
  weather?: {
    isDrought?: boolean;
    isBadtide?: boolean;
    cycleDayNumber?: number;
    cycleLength?: number;
    droughtDuration?: number;
  };

  /**
   * Injects synthetic building entities into the Entities array.
   * Supports both the legacy simple shape (templateName + finished + coordinates)
   * and the rich FakeBuildingDescriptor shape with full component control.
   * Entity IDs are auto-generated as "bld-1", "bld-2", … when not specified.
   * The low-level `entities` override wins when both are provided.
   */
  buildings?: Array<FakeBuildingDescriptor>;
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

  if (opts?.weather !== undefined) {
    const w = opts.weather;
    const svc: Record<string, unknown> = {};
    if (w.isDrought !== undefined) svc["IsDrought"] = w.isDrought;
    if (w.isBadtide !== undefined) svc["IsBadtide"] = w.isBadtide;
    if (w.cycleDayNumber !== undefined) svc["CycleDayNumber"] = w.cycleDayNumber;
    if (w.cycleLength !== undefined) svc["CycleLength"] = w.cycleLength;
    if (w.droughtDuration !== undefined) svc["DroughtDuration"] = w.droughtDuration;
    syntheticSingletons["WeatherDurationService"] = svc;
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
      const id = bld.id ?? `bld-${idx + 1}`;
      const finished = bld.finished ?? true;
      const coords = bld.coordinates ?? { X: idx, Y: 0, Z: 0 };

      const components: Record<string, unknown> = {
        Buildable: { IsFinished: finished },
        BlockObject: { Coordinates: coords },
      };

      // Manufactory — only when recipeId is explicitly set (string value) or
      // when recipeFieldName is provided with a non-null recipeId.
      if (bld.recipeId !== undefined && bld.recipeId !== null) {
        const fieldName = bld.recipeFieldName ?? "ProductionRecipeId";
        components["Manufactory"] = { [fieldName]: bld.recipeId };
      } else if (bld.recipeId === null) {
        // Explicitly null: inject Manufactory with no recipe field (for no-recipe tests).
        components["Manufactory"] = {};
      }

      // WorkplaceWorkers
      if (bld.workers !== undefined) {
        const w = bld.workers;
        if ("assignedIds" in w) {
          components["WorkplaceWorkers"] = {
            DesiredWorkers: w.desired,
            AssignedWorkers: w.assignedIds,
          };
        } else {
          components["WorkplaceWorkers"] = {
            DesiredWorkers: w.desired,
            AssignedWorkers: w.assigned,
          };
        }
      }

      // Inventory — stored as nested { Good: { Id }, Amount } shape.
      if (bld.inventory !== undefined && bld.inventory.length > 0) {
        components["Inventory"] = {
          Storage: bld.inventory.map((item) => ({
            Good: { Id: item.goodId },
            Amount: item.amount,
          })),
        };
      }

      // MechanicalNode
      if (bld.power !== undefined) {
        components["MechanicalNode"] = {
          PowerInput: bld.power.input,
          PowerOutput: bld.power.output,
        };
      }

      // Pausable
      if (bld.paused !== undefined) {
        components["Pausable"] = { Paused: bld.paused };
      }

      syntheticEntities.push({
        Id: id,
        TemplateName: bld.templateName,
        Components: components,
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
