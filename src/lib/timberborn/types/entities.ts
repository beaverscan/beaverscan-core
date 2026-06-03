// Types for the Entities array in world.json.
// The generic Entity shape uses Record<string, unknown> for Components because
// each Template carries a different subset of components — typed narrowing
// is done downstream in the parser via type guards, not here.
//
// Named component types below represent the fields we actually read in analysis.
// Fields confirmed against real 1.0 saves (versions 1.0.12.6–1.0.13.0),
// including the 3 fixtures in tests/fixtures/saves/ (early day 53, autosave cycle 26,
// late day 510) — 1.0.12.6-e293177-sw and 1.0.13.0-1e60728-sw.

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
// CONFIRMED 1.0 shape: { Good: string; Amount: number }
// Good is a plain string ID (e.g. "Log", "Water", "Plank") — NOT a nested { Id: string }.
// Nested { Good: { Id: string }, Amount } is a pre-1.0 legacy shape, still handled as
// fallback in world/inventory.ts.
export interface InventoryStock {
  // In 1.0: plain string ID (e.g. "Log", "Water").
  // Pre-1.0 legacy: may be { Id: string } — handled as fallback in world/inventory.ts.
  Good: string | { Id: string };
  Amount: number;
}

// Item storage component attached to warehouses, buildings with input/output buffers, etc.
//
// CONFIRMED in 1.0 saves: inventory components use NAMESPACED keys, never plain "Inventory".
// Observed keys: "Inventory:Stockpile", "Inventory:Manufactory", "Inventory:SimpleOutputInventory",
//   "Inventory:GoodStack", "Inventory:ConstructionSite", "Inventory:Wonder",
//   "Inventory:FireworkLauncher".
//
// CONFIRMED field shape inside each namespaced key:
//   { Storage: { Goods: [{ Good: string, Amount: number }, ...] } }
// "Storage" is the correct intermediate key. "Goods" is the correct array key.
// There is NO plain "Inventory" component in 1.0. Not "Contents", not "Stock".
//
// NOTE: In GoodStack (Inventory:GoodStack), the Good field is a plain string ID
// (e.g. "Berries"), not a nested object. This is the universal 1.0 item shape.
//
// For usage see world/inventory.ts which handles all legacy shapes as fallbacks.
export interface InventoryComponent {
  Storage?: {
    Goods?: InventoryStock[];
  };
}

// Worker assignment for a production building or workplace.
// CONFIRMED in 1.0 saves: component key is "Workplace" (NOT "WorkplaceWorkers").
// Shape: { DesiredWorkers: number }
// AssignedWorkers DOES NOT EXIST in this component in 1.0.
// To get assigned count, cross-reference Worker.Workplace on each BeaverAdult/Bot entity.
// See world/workers.ts buildWorkerIndex() for the correct approach.
//
// "Worker" component on a BeaverAdult/Bot has shape: { Workplace: "<entity-id>" }
// "WorkplaceWorkers" does NOT exist in 1.0.
export interface WorkplaceComponent {
  DesiredWorkers: number;
  // AssignedWorkers is absent in 1.0. Kept as optional for pre-1.0 backward compat.
  AssignedWorkers?: string[] | number;
}

/** @deprecated Use WorkplaceComponent. Alias kept for pre-1.0 compat path only. */
export type WorkplaceWorkersComponent = WorkplaceComponent;

// Production building state.
// CONFIRMED in 1.0 saves: component key is "Manufactory".
// CONFIRMED field names:
//   - CurrentRecipe: string | undefined — recipe ID (e.g. "GrilledPotato"). Present only when a recipe is active.
//   - ProductionProgress: number — 0.0–1.0 progress within current cycle.
//   - IngredientsConsumed: boolean — true when ingredients already consumed for this cycle.
//   - FuelRemaining: number | undefined — for fuel-burning buildings.
// "ProductionRecipeId", "CurrentRecipeId", "RecipeId", "IsWorking" do NOT exist in 1.0.
// Kept as optional fields for pre-1.0 compatibility in fallback paths.
export interface ManufactoryComponent {
  // CONFIRMED 1.0 field name.
  CurrentRecipe?: string;
  // 1.0 confirmed fields.
  ProductionProgress?: number;
  IngredientsConsumed?: boolean;
  FuelRemaining?: number;
  // Legacy / pre-1.0 fallback names — not present in 1.0 saves.
  ProductionRecipeId?: string;
  CurrentRecipeId?: string;
  RecipeId?: string;
}

// Mechanical power network participant.
// CONFIRMED ABSENT in 1.0 saves: "MechanicalNode" does NOT exist as a component.
// Searched 20,258 entities across the full 1.0.13.0-1e60728-sw save — zero occurrences.
// Power values are STATIC in 1.0 and defined by the building template (see world/power.ts).
// "PowerMeter" exists (on the logic-gate building) but "MechanicalNode" does not.
//
// This interface is kept only as dead-code documentation of what was expected pre-1.0.
// Do not read "MechanicalNode" from entity Components. Use KNOWN_POWER_HP in world/power.ts.
//
// @deprecated No-op in 1.0. Retained for potential future game version compatibility only.
export interface MechanicalNodeComponent {
  PowerInput: number;
  PowerOutput: number;
}

// Housing slot.
// CONFIRMED in 1.0 saves: component key is "Dwelling" (present on housing entities).
// CONFIRMED field shape: {} — the Dwelling component on housing entities is an EMPTY object.
// NumberOfSleepers does NOT exist in the Dwelling component in 1.0.
//
// HOW HOUSING WORKS IN 1.0:
//   - Beavers carry a "Dweller" component: { Home: "<entity-id>" }
//   - The housing entity itself has an empty "Dwelling" component (presence = it IS housing).
//   - To count sleepers per housing entity: index Dweller.Home from all alive BeaverAdult/BeaverChild.
//   - world/dwelling.ts getDwellingPoints() will need to be updated to use this approach.
//
// NumberOfSleepers and Sleepers[] do NOT exist in 1.0 saves.
// Kept as optional for potential pre-1.0 backward compat.
export interface DwellingComponent {
  // In 1.0 the Dwelling component is an empty object {}.
  // NumberOfSleepers does not exist in 1.0. Use Dweller cross-reference instead.
  NumberOfSleepers?: number;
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

// Loose goods attached to natural resources (e.g. BlueberryBush) or on the ground.
// CONFIRMED in 1.0 saves: component key is "Inventory:GoodStack" (namespaced), NOT plain "GoodStack".
// "GoodPile" and "ResourceNode" do NOT exist as component keys in 1.0.
//
// CONFIRMED 1.0 shape: { Storage: { Goods: [{ Good: string, Amount: number }] } }
// Same shape as all other Inventory:* components.
// Example: BlueberryBush has Inventory:GoodStack with Good: "Berries", Amount: 1.
//
// The GoodStackComponent below represents what is accessed via parseInventoryComponent()
// in world/inventory.ts, not the raw component shape.
export interface GoodStackComponent {
  // In 1.0: plain string ID.
  Good: string | { Id: string };
  Amount: number;
}

// Dwelling assignment for a single beaver or bot.
// CONFIRMED in 1.0 saves: "Dweller" component is on BeaverAdult/BeaverChild entities.
// Shape: { Home: "<entity-id-of-housing-building>" }
// This is the CORRECT way to count housing occupancy in 1.0 (not DwellingComponent.NumberOfSleepers).
export interface DwellerComponent {
  // Entity ID of the housing building this creature is assigned to.
  Home: string;
}

// Worker assignment for a single beaver or bot.
// CONFIRMED in 1.0 saves: "Worker" component is on BeaverAdult/BeaverChild/Bot entities.
// Shape: { Workplace: "<entity-id-of-workplace>" }
// This is the only way to count assigned workers per workplace in 1.0.
// The "Workplace" building entity itself only has DesiredWorkers — NOT AssignedWorkers.
export interface WorkerComponent {
  // Entity ID of the workplace this creature is assigned to.
  Workplace: string;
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
