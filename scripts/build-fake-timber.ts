/**
 * build-fake-timber.ts
 *
 * Helper for constructing synthetic .timber buffers in tests.
 * No test logic here — only construction. Import this from test files.
 *
 * All ZIP construction uses fflate.zipSync so tests never depend on real saves.
 *
 * Schema matches 1.0 saves (confirmed against 17 real saves, versions 1.0.12.6–1.0.13.0):
 *   - Entity discriminator field is "Template" (NOT "TemplateName").
 *   - MapSize singleton has nested Size.{X,Y} (NOT flat X/Y).
 *   - No Buildable.IsFinished; finished buildings use absence of ConstructionSite.
 */

import { zipSync, strToU8 } from "fflate";

/** Inventory item injected into the Inventory component of a building. */
export interface FakeBuildingInventoryItem {
  /** Good ID string, e.g. "Log", "Water", "Bread". */
  goodId: string;
  amount: number;
}

/**
 * Power data for a building.
 *
 * @deprecated In Timberborn 1.0, power values are NOT stored in entity Components
 * (there is no MechanicalNode component). Power is determined purely by template
 * name via the KNOWN_POWER_HP catalog in world/power.ts. This field is retained
 * for backwards-compatibility with production test helpers that still inject
 * MechanicalNode for the detect-idle "no-power" cause path, but it is IGNORED
 * by the power analysis module (buildPowerNetworks / getPowerNodes).
 *
 * For power analysis tests, use template names that appear in KNOWN_POWER_HP
 * (e.g. "WaterWheel.Folktails", "LumberMill.Folktails") — no power field needed.
 */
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
  /**
   * Whether the building is finished (defaults to true).
   * Finished = has BlockObject, no ConstructionSite components.
   * Under construction = has BlockObject + ConstructionSite.
   * Note: Buildable.IsFinished does NOT exist in 1.0 saves.
   */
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
  /**
   * Extra components to inject verbatim (e.g. { Growable: {} } to mark as natural resource,
   * or { ConstructionSite: {} } to mark as under construction).
   */
  extraComponents?: Record<string, unknown>;
}

export interface FakeWorldOptions {
  gameVersion?: string;
  mapSize?: { X: number; Y: number };
  singletons?: Record<string, unknown>;
  entities?: Array<{
    Id: string;
    Template: string;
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

  /**
   * Injects DayNightCycle.DayNumber (absolute monotonic day counter).
   * This is NOT the cycle display — use colonyCycle for that.
   */
  dayNumber?: number;

  /**
   * Injects GameCycleService.{Cycle, CycleDay} (the human-readable day shown in the UI).
   * Example: { cycle: 26, cycleDay: 1 } matches "Day 26-1.autosave".
   */
  colonyCycle?: { cycle: number; cycleDay: number };

  /**
   * Injects MapSize singleton with the 1.0 schema: MapSize.Size.{X,Y}.
   * Takes precedence over the mapSize field when both are provided.
   */
  mapSizeOverride?: { x: number; y: number };

  /**
   * Injects TerrainMap.Heights.
   * Note: 1.0 saves use TerrainMap.Voxels (no Heights field). This helper
   * injects Heights for backwards-compat test paths and pre-1.0 save testing.
   * Accepts a number[] or a space-separated string — stored as-is.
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
   * Supports the rich FakeBuildingDescriptor shape with full component control.
   * Entity IDs are auto-generated as "bld-1", "bld-2", … when not specified.
   * The low-level `entities` override wins when both are provided.
   */
  buildings?: Array<FakeBuildingDescriptor>;

  /**
   * Injects beaver/bot entities into the Entities array (for population tests).
   *
   * Accepts two forms:
   *   - Array form (preferred): Array of { template, alive?, id? } descriptors.
   *   - Legacy object form (backwards compat): { adults, children, bots } count object.
   *     Generates BeaverAdult × adults, BeaverChild × children, Bot.Folktails × bots entities.
   */
  population?:
    | Array<{
        template: "BeaverAdult" | "BeaverChild" | "Bot.Folktails";
        alive?: boolean; // defaults true
        id?: string;
      }>
    | {
        adults: number;
        children: number;
        bots: number;
      };
}

/**
 * Builds a minimal world.json text that satisfies the WorldFile shape.
 *
 * Schema matches 1.0 saves:
 *   - Entity discriminator: "Template" field.
 *   - MapSize: { Size: { X, Y } } (nested).
 *   - No Buildable.IsFinished; finished buildings lack ConstructionSite.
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
  // Heights is injected as a test-helper default so MapCanvas renders correctly in tests.
  // NOTE: real 1.0 saves use TerrainMap.Voxels (not Heights). The Heights field is only
  // relevant for tests that exercise the MapCanvas terrain render path.
  const defaultHeights: number[] = Array(tileCount).fill(1);

  // Default singletons with 1.0-correct MapSize schema: MapSize.Size.{X,Y}
  const defaultSingletons: Record<string, unknown> = {
    MapSize: { Size: { X: mapX, Y: mapY } },
    TerrainMap: { Heights: defaultHeights },
  };

  // Apply high-level helpers into a synthetic singletons patch.
  const syntheticSingletons: Record<string, unknown> = {};

  if (opts?.dayNumber !== undefined) {
    syntheticSingletons["DayNightCycle"] = {
      DayNumber: opts.dayNumber,
    };
  }

  if (opts?.colonyCycle !== undefined) {
    syntheticSingletons["GameCycleService"] = {
      Cycle: opts.colonyCycle.cycle,
      CycleDay: opts.colonyCycle.cycleDay,
    };
  }

  if (opts?.mapSizeOverride !== undefined) {
    // Overwrite the default MapSize with 1.0 schema.
    syntheticSingletons["MapSize"] = {
      Size: { X: opts.mapSizeOverride.x, Y: opts.mapSizeOverride.y },
    };
  }

  if (opts?.heights !== undefined) {
    // Inject TerrainMap.Heights for pre-1.0 compatibility tests.
    syntheticSingletons["TerrainMap"] = { Heights: opts.heights };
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
    Template: string;
    Components: Record<string, unknown>;
  }> = [];

  if (opts?.buildings !== undefined) {
    opts.buildings.forEach((bld, idx) => {
      const id = bld.id ?? `bld-${idx + 1}`;
      const finished = bld.finished ?? true;
      const coords = bld.coordinates ?? { X: idx, Y: 0, Z: 0 };

      const components: Record<string, unknown> = {
        // BlockObject is always present for a placed building.
        BlockObject: { Coordinates: coords },
        // ConstructionSite injected only when building is NOT finished.
        ...(finished ? {} : { ConstructionSite: {} }),
        ...(bld.extraComponents ?? {}),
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
        Template: bld.templateName,
        Components: components,
      });
    });
  }

  // Build synthetic population entities (beavers / bots).
  // Supports both the array form and the legacy { adults, children, bots } object form.
  if (opts?.population !== undefined) {
    if (Array.isArray(opts.population)) {
      // Array form (preferred).
      opts.population.forEach((pop, idx) => {
        const id = pop.id ?? `creature-${idx + 1}`;
        const alive = pop.alive ?? true;
        syntheticEntities.push({
          Id: id,
          Template: pop.template,
          Components: { Character: { Alive: alive } },
        });
      });
    } else {
      // Legacy object form: { adults, children, bots }.
      const legacy = opts.population as { adults: number; children: number; bots: number };
      for (let i = 0; i < (legacy.adults ?? 0); i++) {
        syntheticEntities.push({ Id: `adult-${i + 1}`, Template: "BeaverAdult", Components: { Character: { Alive: true } } });
      }
      for (let i = 0; i < (legacy.children ?? 0); i++) {
        syntheticEntities.push({ Id: `child-${i + 1}`, Template: "BeaverChild", Components: { Character: { Alive: true } } });
      }
      for (let i = 0; i < (legacy.bots ?? 0); i++) {
        syntheticEntities.push({ Id: `bot-${i + 1}`, Template: "Bot.Folktails", Components: { Character: { Alive: true } } });
      }
    }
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
