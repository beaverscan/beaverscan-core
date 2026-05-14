// Detects buildings that are finished but not contributing to production, and why.
//
// Priority order of idle causes (D4, prompt §2):
//   paused > no-power > no-worker > no-input > no-recipe
//
// Buildings without a Manufactory component (housing, decorations, paths) are NOT
// included unless they are paused.

import type { WorldFile, Entity } from "../../types";
import {
  isPaused,
  getManufactory,
  getWorkers,
  buildWorkerIndex,
  getInventoryGoods,
  computeGlobalPowerDeficit,
} from "../../world";
import { buildPowerNetworks } from "../power/build-networks";
import type { PowerNetwork } from "../power/types";
import type { CatalogPort } from "./ports";
import type { IdleBuilding, IdleCause } from "./types";

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Returns true when the entity is a finished building per 1.0 save schema.
 *
 * A finished building must have BlockObject AND must NOT be a natural resource
 * or under construction. Buildable.IsFinished does NOT exist in 1.0 saves.
 *
 * Tolerant: returns false on any malformed input.
 */
function isFinished(entity: Entity): boolean {
  const components = entity.Components;
  if (!isPlainObject(components)) return false;
  if (!("BlockObject" in components)) return false;
  if ("Growable" in components) return false;
  if ("LivingNaturalResource" in components) return false;
  if ("LivingWaterNaturalResource" in components) return false;
  // Only the bare "ConstructionSite" component flags active construction;
  // "Inventory:ConstructionSite" lingers post-build on many finished buildings
  // as leftover material inventory and must NOT be treated as under-construction.
  if ("ConstructionSite" in components) return false;
  return true;
}

/**
 * Returns true when the entity has a MechanicalNode.PowerInput > 0.
 * Tolerant: returns false on any malformed input.
 */
function hasPowerInput(entity: Entity): boolean {
  const components = entity.Components;
  if (!isPlainObject(components)) return false;
  const node = components["MechanicalNode"];
  if (!isPlainObject(node)) return false;
  const input = node["PowerInput"];
  return typeof input === "number" && input > 0;
}

/**
 * Returns true when the entity's inventory lacks all inputs required for one production cycle.
 * Conservative: if any required input is missing or insufficient, returns true (no-input).
 * Returns false when the recipe has no inputs (e.g. LumberjackFlag, Mine).
 */
function lacksRequiredInputs(
  entity: Entity,
  recipeId: string,
  catalog: CatalogPort
): boolean {
  // Use resolveRecipeForBuilding when available (1.0 short IDs like "GrilledPotato")
  const recipe = catalog.resolveRecipeForBuilding
    ? catalog.resolveRecipeForBuilding(entity.Template, recipeId)
    : catalog.getRecipe(recipeId);
  if (recipe === null || recipe.inputs.length === 0) return false;

  const inventory = getInventoryGoods(entity);
  const stockMap = new Map<string, number>();
  for (const entry of inventory) {
    stockMap.set(entry.goodId, (stockMap.get(entry.goodId) ?? 0) + entry.amount);
  }

  for (const required of recipe.inputs) {
    const have = stockMap.get(required.goodId) ?? 0;
    if (have < required.amount) return true;
  }
  return false;
}

/**
 * Detects all finished buildings that are idle and returns them with their primary cause.
 *
 * Cause priority (first matching wins):
 *   1. paused    — Pausable.Paused === true
 *   2. no-power  — MechanicalNode.PowerInput > 0 AND the entity's own power network
 *                  has hasDeficit === true (per-network resolution via buildPowerNetworks).
 *                  Fallback: if the entity does not appear in any known network, falls
 *                  back to the global deficit heuristic (computeGlobalPowerDeficit) to
 *                  handle edge cases in saves with corrupted/unknown topology.
 *   3. no-worker — WorkplaceWorkers.desired > 0 AND assigned === 0
 *   4. no-input  — Manufactory with valid recipe but inventory lacks an input for one cycle
 *   5. no-recipe — has Manufactory component but recipeId is null
 *
 * Buildings without Manufactory are only reported if paused.
 */
export function detectIdleBuildings(
  world: WorldFile,
  catalog: CatalogPort
): IdleBuilding[] {
  const entities = world.Entities;
  if (!Array.isArray(entities) || entities.length === 0) return [];

  // Build per-network power map: entityId → PowerNetwork for O(1) lookup.
  // This replaces the global deficit heuristic for power-deficit detection.
  const networks = buildPowerNetworks(world);
  const entityNetworkMap = new Map<string, PowerNetwork>();
  for (const network of networks) {
    for (const node of network.nodes) {
      entityNetworkMap.set(node.entityId, network);
    }
  }

  // Global deficit heuristic retained as fallback for entities not found in any network
  // (edge case: corrupted saves or entities with MechanicalNode but no coordinates).
  const globalPowerDeficit = computeGlobalPowerDeficit(world);

  // Build worker index once — O(n) scan for cross-referenced Worker components (1.0 schema).
  const workerIndex = buildWorkerIndex(world);

  const result: IdleBuilding[] = [];

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;

    if (!isFinished(entity)) continue;

    // --- Priority 1: paused ---
    if (isPaused(entity)) {
      result.push({
        entityId: entity.Id,
        templateName: entity.Template,
        cause: "paused" satisfies IdleCause,
      });
      continue;
    }

    // Check whether this entity has a Manufactory component.
    const mfg = getManufactory(entity);

    if (mfg === null) {
      // Non-production building and not paused — skip.
      continue;
    }

    // --- Priority 2: no-power (per-network resolution) ---
    // Only flag if the building actually needs power AND its network has a deficit.
    if (hasPowerInput(entity)) {
      const network = entityNetworkMap.get(entity.Id);
      const networkHasDeficit =
        network !== undefined
          ? network.hasDeficit
          : globalPowerDeficit.hasDeficit; // fallback for isolated/unknown topology

      if (networkHasDeficit) {
        result.push({
          entityId: entity.Id,
          templateName: entity.Template,
          cause: "no-power" satisfies IdleCause,
        });
        continue;
      }
    }

    // --- Priority 3: no-worker ---
    const workers = getWorkers(entity, workerIndex);
    if (workers !== null && workers.desired > 0 && workers.assigned === 0) {
      result.push({
        entityId: entity.Id,
        templateName: entity.Template,
        cause: "no-worker" satisfies IdleCause,
      });
      continue;
    }

    // --- Priority 4: no-input ---
    // Only checked when there is a valid recipe.
    if (mfg.recipeId !== null && lacksRequiredInputs(entity, mfg.recipeId, catalog)) {
      result.push({
        entityId: entity.Id,
        templateName: entity.Template,
        cause: "no-input" satisfies IdleCause,
      });
      continue;
    }

    // --- Priority 5: no-recipe ---
    if (mfg.recipeId === null) {
      result.push({
        entityId: entity.Id,
        templateName: entity.Template,
        cause: "no-recipe" satisfies IdleCause,
      });
      continue;
    }
  }

  return result;
}
