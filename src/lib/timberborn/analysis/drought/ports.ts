// Port for catalog access in the drought bounded context.
// Reuses the same interface as the production port — kept as a separate file
// to make each bounded context self-contained per ISP.

import type { Recipe, Building, Good } from "../../catalog";
import {
  getRecipe,
  getBuilding,
  listRecipesForBuilding,
  getGood,
} from "../../catalog";

export type { Recipe, Building, Good };

/**
 * Read-only catalog access for drought analysis.
 * Currently unused in classify/project functions, but included for parity with
 * the production port and forward compatibility.
 */
export interface CatalogPort {
  getRecipe(id: string): Recipe | null;
  getBuilding(templateName: string): Building | null;
  listRecipesForBuilding(templateName: string): readonly Recipe[];
  getGood(id: string): Good | null;
}

/**
 * Creates the default CatalogPort wrapping the static catalog JSON.
 * reason: keep adapter optional and test-mockable per DIP.
 */
export function createCatalogPort(): CatalogPort {
  return {
    getRecipe,
    getBuilding,
    listRecipesForBuilding,
    getGood,
  };
}
