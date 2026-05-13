// Types for the Entities array in world.json.
// The generic Entity shape uses Record<string, unknown> for Components because
// each TemplateName carries a different subset of components — typed narrowing
// is done downstream in the parser via type guards, not here.
//
// Named component types below represent the fields we actually read in analysis.
// Fields marked TODO need confirmation against real fixtures in week 1.

import type { Vector3Int } from "./singletons";

// Base entity shape. Every object in the Entities array has at least these fields.
export interface Entity {
  // UUID v4, stable within a save, not stable across saves of the same colony.
  Id: string;
  // C# template name from the game's prefab registry, e.g. "LumberjackFlag", "Beaver".
  TemplateName: string;
  // Sparse map of component name → component state.
  // reason: each template carries different components; unknown avoids casting to any.
  Components: Record<string, unknown>;
}

// --- Known component types ---
// These are narrowed from Entity.Components when the parser needs specific data.
// All are partial: a component may omit optional fields depending on game version.

// Grid position and orientation of a placed building or object.
// TODO: verify component key name ("BlockObject" vs "PositionableBlock" or "CoordinateBlock")
export interface BlockObjectComponent {
  Coordinates: Vector3Int;
  // Rotation step. Hypothesis: "Cw0" | "Cw90" | "Cw180" | "Cw270".
  // TODO: verify orientation value strings.
  Orientation: string;
}

// Construction state of a building.
// TODO: verify component key name ("Buildable") and field name ("IsFinished" vs "IsConstructed")
export interface BuildableComponent {
  IsFinished: boolean;
}

// Single line item in an inventory storage array.
// TODO: verify full shape — hypothesis is nested { Good: { Id: string }; Amount: number }
// but may be flat { GoodId: string; Amount: number } or similar.
export interface InventoryStock {
  Good: { Id: string };
  Amount: number;
}

// Item storage component attached to warehouses, buildings with input/output buffers, etc.
// TODO: verify component key name ("Inventory") and field name ("Storage" vs "Goods" or "Contents")
export interface InventoryComponent {
  // TODO: verify "Storage" field name and InventoryStock shape against real fixture.
  Storage: InventoryStock[];
}

// Worker assignment for a production building or workplace.
// TODO: verify component key name ("WorkplaceWorkers" vs "Workplace" or "Workers")
export interface WorkplaceWorkersComponent {
  DesiredWorkers: number;
  // Entity IDs of currently assigned workers.
  // TODO: verify "AssignedWorkers" field name and that it's an ID array (not a count).
  AssignedWorkers: string[];
}

// Production building state.
// TODO: verify component key name ("Manufactory") and all field names below.
export interface ManufactoryComponent {
  // ID into the recipes catalog.
  // TODO: verify field name ("ProductionRecipeId" vs "CurrentRecipeId" or "RecipeId")
  ProductionRecipeId: string;
  IsWorking: boolean;
}

// Mechanical power network participant (consumers and producers).
// TODO: verify component key name ("MechanicalNode" vs "PoweredObject" or "Generator")
export interface MechanicalNodeComponent {
  // Watts consumed (consumers) or 0 (producers).
  PowerInput: number;
  // Watts produced (producers) or 0 (consumers).
  PowerOutput: number;
}

// Housing slot.
// TODO: verify component key name ("Dwelling") and field names.
export interface DwellingComponent {
  NumberOfSleepers: number;
  // Entity IDs of assigned residents.
  // TODO: verify "Sleepers" field name and that it's an ID array.
  Sleepers: string[];
}

// Beaver (adult or child) demographic data.
// TODO: verify component key name — hypothesis "BeaverAdult" / "BeaverChild" as separate
// components, but may be a single "Beaver" component with a "LifeStage" discriminator.
export interface BeaverDemographicComponent {
  // Age in in-game days.
  Age: number;
  // Aggregate wellbeing score, 0.0–1.0 or 0–100 — TODO: verify scale.
  WellbeingScore: number;
}

// Bot demographic data (Badwater Bots faction variant).
// TODO: verify component key name ("BotSpec" vs "Bot" or "RobotSpec")
export interface BotSpecComponent {
  Age: number;
  WellbeingScore: number;
}

// Loose goods on the ground (not in an inventory).
// TODO: verify component key name ("GoodStack" vs "GoodPile" or "ResourceNode")
export interface GoodStackComponent {
  Good: { Id: string };
  Amount: number;
}

// --- Type guard helper ---
// Narrows an Entity's Components to include a specific typed component.
// Usage: if (hasComponent<BuildableComponent>(entity, "Buildable")) { entity.Components.Buildable.IsFinished }
export function hasComponent<T>(
  entity: Entity,
  componentName: string
): entity is Entity & { Components: { [key: string]: unknown } & Record<typeof componentName, T> } {
  return componentName in entity.Components;
}
