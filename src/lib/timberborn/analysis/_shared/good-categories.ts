// Shared good-category constants for analysis modules.
//
// FOOD_GOOD_IDS is derived dynamically from the catalog at module load time.
// reason: using catalog as the source of truth avoids duplicating the category mapping
// and ensures new food goods added to goods.json are picked up automatically.
//
// WATER_GOOD_ID is hardcoded because Water is a unique fluid with a known ID.
// TODO: verify exact Good.Id casing ("Water") against real 1.0 fixtures — assumed PascalCase.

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
 * Good ID for water in the catalog.
 * TODO: verify exact casing against real 1.0 fixtures.
 */
export const WATER_GOOD_ID = "Water";
