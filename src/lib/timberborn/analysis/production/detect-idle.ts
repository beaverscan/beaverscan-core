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
  getInventoryGoods,
  computeGlobalPowerDeficit,
} from "../../world";
import type { CatalogPort } from "./ports";
import type { IdleBuilding, IdleCause } from "./types";

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Returns true when the entity has Components.Buildable.IsFinished === true.
 * Tolerant: returns false on any malformed input.
 */
function isFinished(entity: Entity): boolean {
  const components = entity.Components;
  if (!isPlainObject(components)) return false;
  const buildable = components["Buildable"];
  if (!isPlainObject(buildable)) return false;
  return buildable["IsFinished"] === true;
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
  const recipe = catalog.getRecipe(recipeId);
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
 *   1. paused        — Pausable.Paused === true
 *   2. no-power      — MechanicalNode.PowerInput > 0 AND global power deficit detected
 *   3. no-worker     — WorkplaceWorkers.desired > 0 AND assigned === 0
 *   4. no-input      — Manufactory with valid recipe but inventory lacks an input for one cycle
 *   5. no-recipe     — has Manufactory component but recipeId is null
 *
 * Buildings without Manufactory are only reported if paused.
 *
 * TODO: per-network power precision pending week 7-8. Currently uses global deficit heuristic.
 * TODO: per-network power precision pending week 7-8 power module.
 */
export function detectIdleBuildings(
  world: WorldFile,
  catalog: CatalogPort
): IdleBuilding[] {
  const entities = world.Entities;
  if (!Array.isArray(entities) || entities.length === 0) return [];

  // Compute global power deficit once — reused for every entity (D4 heuristic).
  const powerDeficit = computeGlobalPowerDeficit(world);

  const result: IdleBuilding[] = [];

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;

    if (!isFinished(entity)) continue;

    // --- Priority 1: paused ---
    if (isPaused(entity)) {
      result.push({
        entityId: entity.Id,
        templateName: entity.TemplateName,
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

    // --- Priority 2: no-power ---
    // Only flag if the building actually needs power AND there is a global deficit.
    if (hasPowerInput(entity) && powerDeficit.hasDeficit) {
      result.push({
        entityId: entity.Id,
        templateName: entity.TemplateName,
        // TODO: per-network power precision pending week 7-8 power module.
        cause: "no-power" satisfies IdleCause,
      });
      continue;
    }

    // --- Priority 3: no-worker ---
    const workers = getWorkers(entity);
    if (workers !== null && workers.desired > 0 && workers.assigned === 0) {
      result.push({
        entityId: entity.Id,
        templateName: entity.TemplateName,
        cause: "no-worker" satisfies IdleCause,
      });
      continue;
    }

    // --- Priority 4: no-input ---
    // Only checked when there is a valid recipe.
    if (mfg.recipeId !== null && lacksRequiredInputs(entity, mfg.recipeId, catalog)) {
      result.push({
        entityId: entity.Id,
        templateName: entity.TemplateName,
        cause: "no-input" satisfies IdleCause,
      });
      continue;
    }

    // --- Priority 5: no-recipe ---
    if (mfg.recipeId === null) {
      result.push({
        entityId: entity.Id,
        templateName: entity.TemplateName,
        cause: "no-recipe" satisfies IdleCause,
      });
      continue;
    }
  }

  return result;
}
