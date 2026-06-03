// Shared good-category constants for analysis modules.
//
// FOOD_GOOD_IDS is derived dynamically from the catalog at module load time.
// reason: using catalog as the source of truth avoids duplicating the category mapping
// and ensures new food goods added to goods.json are picked up automatically.
//
// WATER_GOOD_ID is hardcoded because Water is a unique fluid with a known ID.
// CONFIRMED in 1.0 saves: Good.Id for water is "Water" (PascalCase, plain string).
// Confirmed from real saves: WaterPump outputs "Water", MediumTank stores "Water".
// Badwater (contaminated water) uses "Badwater" (also PascalCase, confirmed).

import { listGoodsByCategory } from "../../catalog";

/**
 * Stable list of all good IDs whose category is "food" in the catalog.
 * Populated once at module load time from the static catalog.
 * Sorted alphabetically for deterministic ordering in tests.
 */
export const FOOD_GOOD_IDS: readonly string[] = listGoodsByCategory("food")
  .map((g) => g.id)
  .sort();

/**
 * Good ID for water.
 * CONFIRMED in 1.0 saves: "Water" (PascalCase).
 */
export const WATER_GOOD_ID = "Water";

/**
 * Good ID for badwater (contaminated water).
 * CONFIRMED in 1.0 saves: "Badwater" (PascalCase).
 */
export const BADWATER_GOOD_ID = "Badwater";
