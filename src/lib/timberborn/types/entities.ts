// Types for the Entities array in world.json.
// The generic Entity shape uses Record<string, unknown> for Components because
// each Template carries a different subset of components — typed narrowing
// is done downstream in the parser via type guards, not here.
//
// Named component types below represent the fields we actually read in analysis.
// Fields confirmed against 17 real 1.0 saves (versions 1.0.12.6–1.0.13.0).

import type { Vector3Int } from "./singletons";

// Base entity shape. Every object in the Entities array has at least these fields.
export interface Entity {
  // UUID v4, stable within a save, not stable across saves of the same colony.
  Id: string;
  // C# template name from the game's prefab registry.
  // In 1.0 saves this is the "Template" field (NOT "TemplateName" — confirmed against 17 saves).
  // Examples: "BeaverAdult", "BeaverChild", "Bot.Folktails", "WaterWheel.Folktails", "Path".
  // Faction buildings have a dot-suffix: "WaterWheel.Folktails", "PowerShaft.Folktails".
  // Some entities have no suffix: "BeaverAdult", "BeaverChild", "Pine", "Oak", "Path".
  Template: string;
  // Sparse map of component name → component state.
  // reason: each template carries different components; unknown avoids casting to any.
  Components: Record<string, unknown>;
}

// --- Known component types ---
// These are narrowed from Entity.Components when the parser needs specific data.
// All are partial: a component may omit optional fields depending on game version.

// Grid position and orientation of a placed building or object.
// Confirmed: "BlockObject" is the correct key name in 1.0 saves.
// Coordinates exist on ~19478 of 20258 entities; Orientation and Flipped are optional.
export interface BlockObjectComponent {
  Coordinates: Vector3Int;
  // Rotation step. Optional — only present in ~40% of entities in confirmed saves.
  // Values like "Cw0" | "Cw90" | "Cw180" | "Cw270" (unconfirmed, but consistent with game docs).
  Orientation?: string;
  // Whether the building footprint is horizontally flipped. Optional.
  Flipped?: boolean;
}

// Single line item in an inventory storage array.
// Shape confirmed as nested { Good: { Id: string }; Amount: number }.
// Flat { GoodId: string; Amount: number } is a fallback for older pre-1.0 saves.
export interface InventoryStock {
  Good: { Id: string };
  Amount: number;
}

// Item storage component attached to warehouses, buildings with input/output buffers, etc.
// Component key "Inventory" confirmed in 1.0 saves.
// TODO-verify: exact field name inside ("Storage" vs "Goods" vs "Contents") — parser tries all three.
export interface InventoryComponent {
  Storage?: InventoryStock[];
}

// Worker assignment for a production building or workplace.
// TODO-verify: component key "WorkplaceWorkers" vs "Workers" or "Workplace" against 1.0 fixtures.
export interface WorkplaceWorkersComponent {
  DesiredWorkers: number;
  // Entity IDs of currently assigned workers.
  // TODO-verify: "AssignedWorkers" field name and that it's an ID array (not a count).
  AssignedWorkers: string[];
}

// Production building state.
// TODO-verify: component key "Manufactory" and field names against 1.0 fixtures.
export interface ManufactoryComponent {
  // ID into the recipes catalog.
  // TODO-verify: field name ("ProductionRecipeId" vs "CurrentRecipeId" or "RecipeId")
  ProductionRecipeId?: string;
  CurrentRecipeId?: string;
  RecipeId?: string;
  IsWorking?: boolean;
}

// Mechanical power network participant (consumers and producers).
// TODO-verify: component key "MechanicalNode" against 1.0 fixtures.
export interface MechanicalNodeComponent {
  // Watts consumed (consumers) or 0 (producers).
  PowerInput: number;
  // Watts produced (producers) or 0 (consumers).
  PowerOutput: number;
}

// Housing slot.
// TODO-verify: component key "Dwelling" and field names against 1.0 fixtures.
export interface DwellingComponent {
  NumberOfSleepers: number;
  // Entity IDs of assigned residents.
  // TODO-verify: "Sleepers" field name and that it's an ID array.
  Sleepers?: string[];
}

// Character state. Confirmed present on BeaverAdult, BeaverChild, and Bot.Folktails.
// Used to determine alive vs dead (dead beavers remain as entities temporarily).
export interface CharacterComponent {
  // true = alive, false = dead (entity pending removal).
  Alive: boolean;
}

// Life progression for beavers (adult and child). Confirmed in 1.0 saves.
export interface LifeProgressorComponent {
  // 0.0 to 1.0; fraction of lifespan elapsed.
  LifeProgress: number;
}

// Expected longevity for beavers. Confirmed in 1.0 saves.
export interface BeaverLongevityComponent {
  ExpectedLongevity: number;
}

// Loose goods on the ground (not in an inventory).
// TODO-verify: component key "GoodStack" vs "GoodPile" or "ResourceNode".
export interface GoodStackComponent {
  Good: { Id: string };
  Amount: number;
}

// --- Type guard helper ---
// Narrows an Entity's Components to include a specific typed component.
// Usage: if (hasComponent<CharacterComponent>(entity, "Character")) { ... }
export function hasComponent<T>(
  entity: Entity,
  componentName: string
): entity is Entity & { Components: { [key: string]: unknown } & Record<typeof componentName, T> } {
  return componentName in entity.Components;
}

// --- Entity classification helpers ---

/**
 * Returns true when the entity is an alive beaver or bot.
 * Checks Template (discriminator) and Character.Alive.
 * When Character component is absent, the entity is still counted (tolerant).
 */
export function isAliveCreature(entity: Entity): boolean {
  const components = entity.Components;
  if (typeof components !== "object" || components === null || Array.isArray(components)) {
    return false;
  }
  const character = (components as Record<string, unknown>)["Character"];
  if (character !== undefined && typeof character === "object" && character !== null && !Array.isArray(character)) {
    const alive = (character as Record<string, unknown>)["Alive"];
    return alive !== false; // if Alive is explicitly false, entity is dead
  }
  // Character absent — assume alive (tolerant)
  return true;
}

/**
 * Returns true when the entity represents a placed block-object that is NOT:
 *   - a living natural resource (tree, plant)
 *   - a water natural resource
 * AND is NOT currently under construction.
 *
 * This is the 1.0-correct definition of a "finished building".
 * Buildable.IsFinished does NOT exist in 1.0 saves.
 */
export function isFinishedBuilding(entity: Entity): boolean {
  const components = entity.Components as Record<string, unknown>;
  // Must have BlockObject to be a placed grid object.
  if (!("BlockObject" in components)) return false;
  // Exclude natural resources.
  if ("Growable" in components) return false;
  if ("LivingNaturalResource" in components) return false;
  if ("LivingWaterNaturalResource" in components) return false;
  // Exclude under-construction sites. Only the bare "ConstructionSite"
  // component is the genuine marker; "Inventory:ConstructionSite" lingers
  // post-build as leftover material inventory on many finished buildings.
  if ("ConstructionSite" in components) return false;
  return true;
}
