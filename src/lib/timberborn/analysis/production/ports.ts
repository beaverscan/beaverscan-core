// Port definition for catalog access in the production bounded context.
// Domain services receive a CatalogPort by parameter — they do NOT import catalog adapters
// directly. This keeps the domain testable by injecting fake ports.
//
// Per DIP: the domain defines the interface; adapters implement it.

import type { Recipe, Building, Good } from "../../catalog";
import {
  getRecipe,
  getBuilding,
  listRecipesForBuilding,
  getGood,
} from "../../catalog";

export type { Recipe, Building, Good };

/**
 * Read-only access to the game's building/recipe/good catalog.
 * Domain services use this port; the default adapter wraps the static catalog JSON.
 */
export interface CatalogPort {
  /** Returns the Recipe with the given id, or null if not found. */
  getRecipe(id: string): Recipe | null;
  /** Returns the Building with the given templateName, or null if not found. */
  getBuilding(templateName: string): Building | null;
  /** Returns all recipes associated with the given building templateName. */
  listRecipesForBuilding(templateName: string): readonly Recipe[];
  /** Returns the Good with the given id, or null if not found. */
  getGood(id: string): Good | null;
}

/**
 * Creates the default CatalogPort that wraps the static catalog JSON.
 * Static import is acceptable here because catalog JSON is an immutable adapter
 * (pure data, no side effects). Tests can still inject their own CatalogPort fakes.
 *
 * reason: keep adapter optional and test-mockable per DIP.
 */
export function createCatalogPort(): CatalogPort {
  // Import the catalog functions directly — they are already indexed as Maps in
  // catalog/index.ts so all operations are O(1). Static import is safe here because
  // catalog JSON is truly immutable and has no side effects.
  return {
    getRecipe,
    getBuilding,
    listRecipesForBuilding,
    getGood,
  };
}
