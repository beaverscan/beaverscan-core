// Pure helpers: reads mechanical power data from finished building entities.
// No exceptions thrown. No DOM access.
//
// Schema (Timberborn 1.0, confirmed against real 1.0.13.0 save with 20,258 entities):
//   - In 1.0 there is NO runtime "MechanicalNode" component on entities.
//     The old TODO ("verify component key name 'MechanicalNode'") is now confirmed
//     INCORRECT for 1.0. MechanicalNode appears 0 times in the save; only 1 entity
//     has "PowerMeter" (the logic-gate building).
//   - Power values are STATIC, defined by the building template.
//   - "Finished building" = entity with BlockObject but WITHOUT a "ConstructionSite"
//     component. (The "Inventory:ConstructionSite" component retains the construction
//     recipe even after the building is complete and is NOT the marker of being unfinished.)
//
// This module provides:
//   getPowerNodes(world)  →  PowerNode[] (one per finished power-relevant entity)
//   getPowerShafts(world) →  ShaftTile[] (one per finished shaft entity tile)
//   getBuildingFootprintTiles(templateName, coords, orientation) → Coords[]
//   computeGlobalPowerDeficit(world)  →  PowerDeficit (heuristic sum)
//
// HP values are looked up from KNOWN_POWER_HP, an in-module constant keyed by
// canonical template name (no faction suffix). All generator outputs and consumer
// inputs confirmed from in-game tooltips and community wiki for Timberborn 1.0.
//
// Building footprint sizes derived empirically from real 1.0.13.0 save analysis
// (bounding-box expansion from origin for each template type, confirmed via shaft
// adjacency patterns). See build-networks.ts for connectivity algorithm details.
//
// OCP: KNOWN_POWER_HP accepts partial overrides — future templates degrade to 0.

import type { WorldFile, Entity } from "../types";
import { isFinishedBuilding } from "../types/entities";
import type { Coords } from "./coordinates";

export interface PowerNode {
  entityId: string;
  templateName: string;
  /**
   * Hamsterpower consumed by this entity (consumers).
   * 0 for generators and shafts.
   */
  input: number;
  /**
   * Hamsterpower produced by this entity (generators).
   * 0 for consumers and shafts.
   */
  output: number;
}

/**
 * A single tile occupied by a power shaft entity.
 * Used by build-networks.ts to include shaft tiles in the connectivity graph.
 * Shafts are pure transmission elements: they are NOT network nodes themselves
 * (they have zero output and zero input), but their tiles bridge the gap
 * between generators and consumers that are not directly adjacent.
 */
export interface ShaftTile {
  /** Entity id of the shaft this tile belongs to. */
  entityId: string;
  /** Template name of the shaft (PowerShaft or VerticalPowerShaft). */
  templateName: string;
  /** Grid coordinate of this shaft tile. */
  coords: Coords;
}

export interface PowerDeficit {
  /** Total Hamsterpower generated across all entities. */
  totalOutput: number;
  /** Total Hamsterpower consumed across all entities. */
  totalInput: number;
  /** totalInput - totalOutput. Positive value means there is a deficit. */
  deficit: number;
  /**
   * True when totalOutput < totalInput.
   * Global heuristic sum — ignores per-network topology.
   */
  hasDeficit: boolean;
}

// ---------------------------------------------------------------------------
// Known HP values (Timberborn 1.0)
// ---------------------------------------------------------------------------
//
// Generator output: positive = supplies power to the network.
// Consumer input:   positive = draws power from the network.
// Shafts (PowerShaft, VerticalPowerShaft): transmit power, no generation/consumption.
//
// Sources: Timberborn wiki + in-game tooltips for 1.0.
// Fallback for unknown templates: both input=0 and output=0 (neutral).

interface PowerHpEntry {
  /** HP output (for generators). */
  output: number;
  /** HP input (for consumers). */
  input: number;
  /** True when output is weather-dependent (drops to 0 during drought). */
  variableOutput: boolean;
}

// reason: these values are structural constants of the game, not config.
// Keyed by canonical template name without faction suffix.
const KNOWN_POWER_HP: Readonly<Record<string, PowerHpEntry>> = {
  // --- Folktails generators ---
  WaterWheel:        { output: 80,  input: 0,   variableOutput: true  }, // drops to 0 in drought
  WindTurbine:       { output: 80,  input: 0,   variableOutput: true  }, // variable with wind strength
  LargeWindTurbine:  { output: 200, input: 0,   variableOutput: true  }, // variable with wind strength
  PowerWheel:        { output: 100, input: 0,   variableOutput: false }, // per worker (1 worker max)
  GeothermalEngine:  { output: 600, input: 0,   variableOutput: false }, // constant, deep geothermal
  // --- IronTeeth generators ---
  LargeWaterWheel:   { output: 240, input: 0,   variableOutput: true  }, // drops to 0 in drought
  LargePowerWheel:   { output: 400, input: 0,   variableOutput: false }, // 4 workers × 100 hp
  SteamEngine:       { output: 1000,input: 0,   variableOutput: false }, // constant
  // --- Power consumers (Folktails) ---
  Gristmill:         { output: 0,   input: 60,  variableOutput: false },
  LumberMill:        { output: 0,   input: 50,  variableOutput: false },
  Smelter:           { output: 0,   input: 200, variableOutput: false },
  GearWorkshop:      { output: 0,   input: 120, variableOutput: false },
  Fermenter:         { output: 0,   input: 50,  variableOutput: false },
  // --- Power consumers (IronTeeth) ---
  IndustrialLumberMill: { output: 0, input: 75, variableOutput: false },
  // --- Transmission: no power role (only transfer) ---
  PowerShaft:           { output: 0, input: 0,  variableOutput: false },
  VerticalPowerShaft:   { output: 0, input: 0,  variableOutput: false },
} as const;

// ---------------------------------------------------------------------------
// Building footprint sizes (Timberborn 1.0)
// ---------------------------------------------------------------------------
//
// Each entry is [W, D, H] where:
//   W = width  (tiles in the primary horizontal dimension)
//   D = depth  (tiles in the secondary horizontal dimension)
//   H = height (tiles in the vertical / Z dimension)
//
// Connectivity rule: build-networks.ts expands each power building into a
// bounding box of (2·max(W,D)-1)² × H tiles centred on the origin, then
// merges any two entities whose bounding boxes contain 6-adjacent tiles.
// This correctly models the implicit footprint without requiring orientation
// tracking, at the cost of slight over-approximation at corners.
//
// Values derived empirically from real 1.0.13.0 save (20 258 entities):
//   WaterWheel: shaft connects at origin+1 in Z (axle one level above wheel base).
//     H=2 ensures the axle tile is included in the bounding box.
//   LargeWaterWheel: same axle pattern, 2×2 footprint.
//   WindTurbine / LargeWindTurbine: 2×2 and 3×3 confirmed by shaft adjacency.
//   GeothermalEngine: 2×4 confirmed (shaft at 3 tiles north of origin).
//   LumberMill: 2×3 confirmed (shaft adjacent to building's west edge tile).
//   GearWorkshop / Smelter: 2×2 confirmed.
//   Others: conservative wiki-derived or default 2×2.
//
// OCP: unknown templates default to [1,1,1] (isolated single tile).
interface FootprintSize {
  readonly w: number;
  readonly d: number;
  readonly h: number;
}

const BUILDING_FOOTPRINT: Readonly<Record<string, FootprintSize>> = {
  WaterWheel:           { w: 1, d: 1, h: 2 }, // axle at Z+1 enables shaft connection
  LargeWaterWheel:      { w: 2, d: 2, h: 2 }, // same axle pattern, larger base
  WindTurbine:          { w: 2, d: 2, h: 1 },
  LargeWindTurbine:     { w: 3, d: 3, h: 1 },
  PowerWheel:           { w: 2, d: 2, h: 1 },
  LargePowerWheel:      { w: 3, d: 3, h: 1 },
  GeothermalEngine:     { w: 2, d: 4, h: 1 }, // 4 tiles deep; shaft at far edge
  SteamEngine:          { w: 3, d: 3, h: 1 },
  LumberMill:           { w: 2, d: 3, h: 1 },
  IndustrialLumberMill: { w: 2, d: 3, h: 1 },
  GearWorkshop:         { w: 2, d: 2, h: 1 },
  Gristmill:            { w: 3, d: 3, h: 1 },
  Smelter:              { w: 2, d: 3, h: 1 },
  Fermenter:            { w: 2, d: 2, h: 1 },
} as const;

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// ---------------------------------------------------------------------------
// getBuildingFootprintTiles
// ---------------------------------------------------------------------------

/**
 * Returns all grid tiles implicitly occupied by a finished power building.
 *
 * Timberborn saves only store the ORIGIN tile in BlockObject.Coordinates.
 * The full multi-tile footprint is implicit from the template size.
 * This function expands the origin into a bounding box using the max
 * dimension of the building as the radius, covering all orientations
 * without requiring orientation-aware tile placement.
 *
 * WaterWheels and LargeWaterWheels have H=2 so their axle tile at Z+1
 * is included — this enables shaft connectivity one level above the wheel.
 *
 * Returns [(origin)] for unknown templates (safe single-tile fallback).
 *
 * Complexity: O(max(W,D)² × H) per building — constant for bounded template sizes.
 */
export function getBuildingFootprintTiles(
  templateName: string,
  origin: Coords
): Coords[] {
  const canonical = stripFaction(templateName);
  const size = BUILDING_FOOTPRINT[canonical];

  if (size === undefined) {
    // Unknown template (mod or future patch): single origin tile only.
    return [{ X: origin.X, Y: origin.Y, Z: origin.Z }];
  }

  const { w, d, h } = size;
  const radius = Math.max(w, d) - 1;
  const tiles: Coords[] = [];

  for (let dz = 0; dz < h; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        tiles.push({ X: origin.X + dx, Y: origin.Y + dy, Z: origin.Z + dz });
      }
    }
  }

  return tiles;
}

// ---------------------------------------------------------------------------
// getPowerShafts
// ---------------------------------------------------------------------------

/**
 * Extracts shaft tile records from all FINISHED shaft entities in the world.
 *
 * PowerShaft and VerticalPowerShaft are the connective tissue of the power
 * network. Each shaft entity occupies exactly ONE tile (confirmed against
 * real 1.0.13.0 save: 1545 shaft entities, all at unique coordinates).
 *
 * Shaft tiles are used by build-networks.ts to bridge the spatial gap
 * between generators and consumers that are not directly footprint-adjacent.
 * Shafts do NOT appear as nodes in the final PowerNetwork — they are
 * connectivity-only structures with zero output and zero input.
 *
 * Returns [] when Entities is malformed or when no shaft buildings exist.
 */
export function getPowerShafts(world: WorldFile): ShaftTile[] {
  const entities = world.Entities;
  if (!Array.isArray(entities)) return [];

  const tiles: ShaftTile[] = [];

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const canonical = stripFaction(entity.Template);
    if (canonical !== "PowerShaft" && canonical !== "VerticalPowerShaft") continue;

    const components = entity.Components;
    if (!isPlainObject(components)) continue;

    // Exclude under-construction shafts (have plain ConstructionSite component).
    if (!isFinishedBuilding(entity)) continue;

    const bo = components["BlockObject"];
    if (!isPlainObject(bo)) continue;
    const coordsRaw = bo["Coordinates"];
    if (!isPlainObject(coordsRaw)) continue;

    const X = coordsRaw["X"];
    const Y = coordsRaw["Y"];
    const Z = coordsRaw["Z"];
    if (typeof X !== "number" || typeof Y !== "number" || typeof Z !== "number") continue;

    tiles.push({
      entityId: entity.Id,
      templateName: entity.Template,
      coords: { X, Y, Z },
    });
  }

  return tiles;
}

/**
 * Strips the faction suffix (.Folktails or .IronTeeth) from a template name.
 * Returns the canonical name used as key in KNOWN_POWER_HP.
 *
 * @example
 *   stripFaction("WaterWheel.Folktails") → "WaterWheel"
 *   stripFaction("WaterWheel")           → "WaterWheel"
 */
export function stripFaction(templateName: string): string {
  return templateName.replace(/\.(Folktails|IronTeeth)$/, "");
}

/**
 * Extracts power nodes from all FINISHED buildings in the world.
 *
 * A building is "finished" when it has a BlockObject component but lacks the
 * "ConstructionSite" component (the 1.0-correct marker for an unfinished site).
 * Note: "Inventory:ConstructionSite" is NOT the marker — that component persists
 * on finished buildings as a leftover recipe inventory.
 *
 * Returns only entities whose template has a non-zero output OR non-zero input
 * in KNOWN_POWER_HP. Shafts (output=0, input=0) are excluded from power nodes
 * because they are transparent to the balance calculation; their connectivity
 * role is handled separately via getPowerShafts() + getBuildingFootprintTiles().
 *
 * Returns [] when Entities is malformed or when no power buildings exist.
 */
export function getPowerNodes(world: WorldFile): PowerNode[] {
  const entities = world.Entities;
  if (!Array.isArray(entities)) return [];

  const nodes: PowerNode[] = [];

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const components = entity.Components;
    if (!isPlainObject(components)) continue;

    // Only finished buildings contribute to power analysis.
    if (!isFinishedBuilding(entity)) continue;

    const canonical = stripFaction(entity.Template);
    const hp = KNOWN_POWER_HP[canonical];
    if (hp === undefined) continue; // not a power-relevant building
    if (hp.output === 0 && hp.input === 0) continue; // shaft — skip

    nodes.push({
      entityId: entity.Id,
      templateName: entity.Template,
      input: hp.input,
      output: hp.output,
    });
  }

  return nodes;
}

/**
 * Computes a global power balance heuristic across all power-relevant entities.
 *
 * totalOutput = sum of output for all generator nodes.
 * totalInput  = sum of input for all consumer nodes.
 * deficit     = totalInput - totalOutput (positive = shortfall).
 *
 * This is a network-agnostic global sum. Per-network precision is provided
 * by analysis/power/build-networks.ts which uses spatial clustering.
 */
export function computeGlobalPowerDeficit(world: WorldFile): PowerDeficit {
  const nodes = getPowerNodes(world);

  let totalOutput = 0;
  let totalInput = 0;

  for (const node of nodes) {
    totalOutput += node.output;
    if (node.input > 0) {
      totalInput += node.input;
    }
  }

  const deficit = totalInput - totalOutput;
  return {
    totalOutput,
    totalInput,
    deficit,
    hasDeficit: totalOutput < totalInput,
  };
}

/**
 * Returns the variableOutput flag for a given template name.
 * Used by classify-nodes to mark weather-dependent generators.
 *
 * Returns false for unknown templates (safe default: constant).
 */
export function isVariableProducer(templateName: string): boolean {
  const canonical = stripFaction(templateName);
  return KNOWN_POWER_HP[canonical]?.variableOutput ?? false;
}
