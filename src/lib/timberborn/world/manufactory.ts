// Pure helper: reads production recipe and progress state from an Entity.
// Returns null when the Manufactory component is absent or malformed.
// No exceptions thrown. No DOM access.

import type { Entity } from "../types";

export interface ManufactoryInfo {
  /** Recipe ID string as stored in the save (e.g. "GrilledPotato"), or null when absent. */
  recipeId: string | null;
  /** Normalised 0–1 progress within the current production cycle. */
  productionProgress: number;
  /** True when the current cycle's ingredients have already been consumed. */
  ingredientsConsumed: boolean;
}

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads Manufactory component from an entity.
 *
 * In Timberborn 1.0 the only recipe field that exists is `CurrentRecipe`.
 * Previous candidates (ProductionRecipeId, CurrentRecipeId, RecipeId) were
 * pre-1.0 hypotheses — confirmed absent in real 1.0 saves.
 *
 * Fallback order for maximum forward-compatibility:
 *   1. CurrentRecipe  (1.0)
 *   2. ProductionRecipeId, CurrentRecipeId, RecipeId  (legacy / future)
 *
 * Returns null when the Manufactory component is absent or not a plain object.
 */
export function getManufactory(entity: Entity): ManufactoryInfo | null {
  const components = entity.Components;
  if (!isPlainObject(components)) return null;

  const mfg = components["Manufactory"];
  if (!isPlainObject(mfg)) return null;

  // Try recipe field name variants in priority order.
  // CurrentRecipe is the confirmed 1.0 field; legacy names kept as fallback.
  const recipeFieldCandidates = [
    "CurrentRecipe",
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

  const productionProgress =
    typeof mfg["ProductionProgress"] === "number" ? mfg["ProductionProgress"] : 0;

  const ingredientsConsumed = mfg["IngredientsConsumed"] === true;

  return { recipeId, productionProgress, ingredientsConsumed };
}
