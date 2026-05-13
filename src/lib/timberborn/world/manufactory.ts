// Pure helper: reads production recipe and working state from an Entity.
// Returns null when the Manufactory component is absent or malformed.
// No exceptions thrown. No DOM access.

import type { Entity } from "../types";

export interface ManufactoryInfo {
  /** Recipe ID string, or null when absent / empty / unrecognized field name. */
  recipeId: string | null;
  /** Whether the building is actively working a recipe cycle. */
  isWorking: boolean;
}

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads Manufactory component from an entity.
 *
 * Recipe field name fallback order (first non-empty string wins):
 *   1. ProductionRecipeId
 *   2. CurrentRecipeId
 *   3. RecipeId
 * TODO: verify exact field name against real 1.0 fixtures.
 *
 * Returns null when the Manufactory component is absent or not a plain object.
 */
export function getManufactory(entity: Entity): ManufactoryInfo | null {
  const components = entity.Components;
  if (!isPlainObject(components)) return null;

  const mfg = components["Manufactory"];
  if (!isPlainObject(mfg)) return null;

  // Try recipe field name variants in priority order.
  const recipeFieldCandidates = [
    "ProductionRecipeId",
    "CurrentRecipeId",
    "RecipeId",
  ] as const;

  let recipeId: string | null = null;
  for (const field of recipeFieldCandidates) {
    const val = mfg[field];
    if (typeof val === "string" && val.length > 0) {
      recipeId = val;
      break;
    }
  }

  const isWorking = mfg["IsWorking"] === true;

  return { recipeId, isWorking };
}
