// Computes the production/consumption balance per good across a WorldFile.
//
// Algorithm (see prompt §2 for decision references):
//   1. For each entity with a Manufactory that has a valid recipeId:
//      - Resolve the recipe from the catalog.
//      - Compute effective output/input rates scaled by worker ratio and paused state.
//      - Accumulate in a goodId → { production, consumption, buildings } map.
//   2. Add per-capita population demand for food and water goods.
//   3. Retrieve current stock for all goods from inventories.
//   4. Compose ProductionBalance[] for every good that appears in prod/cons/stock.
//   5. Sort descending by consumptionPerDay (A3: UI picks TOP 4 easily).

import type { WorldFile, Entity } from "../../types";
import { getPopulation, getAllStocks, getManufactory, getWorkers, isPaused } from "../../world";
import type { CatalogPort } from "./ports";
import type { ProductionBalance, ProductionBalanceBuilding, Severity } from "./types";
import {
  ADULT_FOOD_PER_DAY,
  ADULT_WATER_PER_DAY,
  CHILD_FOOD_PER_DAY,
  CHILD_WATER_PER_DAY,
  DEFAULT_BEAVER_WORK_HOURS,
  FOOD_GOOD_IDS,
  WATER_GOOD_ID,
  CRITICAL_DAYS_THRESHOLD,
} from "./constants";

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

interface GoodAccumulator {
  production: number;
  consumption: number;
  buildings: ProductionBalanceBuilding[];
}

function getOrCreate(map: Map<string, GoodAccumulator>, goodId: string): GoodAccumulator {
  let acc = map.get(goodId);
  if (acc === undefined) {
    acc = { production: 0, consumption: 0, buildings: [] };
    map.set(goodId, acc);
  }
  return acc;
}

/**
 * Computes the effective output or input rate per day for a recipe slot.
 *
 * Formula (D2):
 *   rate = (amount / cycleHours) * workingHoursPerDay * workerRatio * (paused ? 0 : 1)
 *
 * When cycleHours is null (e.g. Fermenter, TappersShack), we cannot compute a rate.
 * Returns 0 in that case (conservative: do not over-count unknown rates).
 * TODO: once fixtures are available, check if cycleHours null buildings have a fallback field.
 */
function effectiveRatePerDay(
  amount: number,
  cycleHours: number | null,
  workerRatio: number,
  paused: boolean
): number {
  if (cycleHours === null || cycleHours <= 0) return 0;
  if (paused) return 0;
  return (amount / cycleHours) * DEFAULT_BEAVER_WORK_HOURS * workerRatio;
}

function computeSeverity(netPerDay: number, daysUntilEmpty: number | null): Severity {
  if (netPerDay >= 0) return "ok";
  if (daysUntilEmpty !== null && daysUntilEmpty <= CRITICAL_DAYS_THRESHOLD) return "critical";
  return "warning";
}

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

/**
 * Computes per-good production/consumption balance across the entire world.
 *
 * Returns an array of ProductionBalance, one per good that has any production,
 * consumption, or stock > 0. Sorted descending by consumptionPerDay.
 *
 * Per decision A3: sorted by consumptionPerDay desc so that UI can take TOP 4 easily.
 */
export function computeProductionBalance(
  world: WorldFile,
  catalog: CatalogPort
): ProductionBalance[] {
  const accumulator = new Map<string, GoodAccumulator>();

  // --- Step 1: Building production / input consumption ---
  const entities = world.Entities;
  if (Array.isArray(entities)) {
    for (const rawEntity of entities) {
      const entity = rawEntity as Entity;

      const mfg = getManufactory(entity);
      if (mfg === null || mfg.recipeId === null) continue;

      const recipe = catalog.getRecipe(mfg.recipeId);
      if (recipe === null) {
        // TODO: log warning — unknown recipe in save. Skipping silently.
        continue;
      }

      // Worker ratio
      let workerRatio: number;
      const workers = getWorkers(entity);
      if (workers === null) {
        // reason: missing component — count building as fully staffed
        workerRatio = 1;
      } else if (workers.desired === 0) {
        // No workers desired → no scaling. Building produces at 0 rate (no workers = no work).
        workerRatio = 0;
      } else {
        workerRatio = workers.assigned / workers.desired;
      }

      const paused = isPaused(entity);

      // Outputs: accumulate as production
      for (const output of recipe.outputs) {
        const rate = effectiveRatePerDay(
          output.amount,
          recipe.cycleHours,
          workerRatio,
          paused
        );
        const acc = getOrCreate(accumulator, output.goodId);
        acc.production += rate;
        if (rate > 0) {
          acc.buildings.push({
            entityId: entity.Id,
            templateName: entity.TemplateName,
            contributionPerDay: rate,
          });
        }
      }

      // Inputs: accumulate as consumption (material consumed per day)
      for (const input of recipe.inputs) {
        const rate = effectiveRatePerDay(
          input.amount,
          recipe.cycleHours,
          workerRatio,
          paused
        );
        if (rate > 0) {
          const acc = getOrCreate(accumulator, input.goodId);
          acc.consumption += rate;
        }
      }
    }
  }

  // --- Step 2: Per-capita population demand ---
  const pop = getPopulation(world);

  if (pop !== null) {
    // Food demand: distributed across all food goods that have stock > 0.
    // If none has stock > 0, assign to first food good alphabetically.
    const stocks = getAllStocks(world);

    const totalFoodConsumption =
      pop.adults * ADULT_FOOD_PER_DAY +
      pop.children * CHILD_FOOD_PER_DAY;
      // Bots: BOT_FOOD_PER_DAY = 0, so not added.

    if (totalFoodConsumption > 0 && FOOD_GOOD_IDS.length > 0) {
      const foodGoodsWithStock = FOOD_GOOD_IDS.filter(
        (gId) => (stocks.get(gId) ?? 0) > 0
      );
      const foodTargets =
        foodGoodsWithStock.length > 0 ? foodGoodsWithStock : [FOOD_GOOD_IDS[0]];
      const perGoodFoodConsumption = totalFoodConsumption / foodTargets.length;

      for (const gId of foodTargets) {
        const acc = getOrCreate(accumulator, gId);
        acc.consumption += perGoodFoodConsumption;
      }
    }

    // Water demand: all attributed to WATER_GOOD_ID.
    const totalWaterConsumption =
      pop.adults * ADULT_WATER_PER_DAY +
      pop.children * CHILD_WATER_PER_DAY;
      // Bots: BOT_WATER_PER_DAY = 0, so not added.

    if (totalWaterConsumption > 0) {
      const acc = getOrCreate(accumulator, WATER_GOOD_ID);
      acc.consumption += totalWaterConsumption;
    }
  }

  // --- Step 3: Stock aggregation ---
  const allStocks = getAllStocks(world);

  // Also include goods that have stock but no production/consumption recorded yet.
  for (const [goodId, amount] of allStocks) {
    if (amount > 0 && !accumulator.has(goodId)) {
      accumulator.set(goodId, { production: 0, consumption: 0, buildings: [] });
    }
  }

  // --- Step 4: Compose ProductionBalance[] ---
  const result: ProductionBalance[] = [];

  for (const [goodId, acc] of accumulator) {
    const currentStock = allStocks.get(goodId) ?? 0;
    const netPerDay = acc.production - acc.consumption;

    let daysUntilEmpty: number | null = null;
    if (netPerDay < 0) {
      // Max with 0: if stock is already 0, result is 0 days.
      daysUntilEmpty = Math.max(0, currentStock / (-netPerDay));
    }

    const severity = computeSeverity(netPerDay, daysUntilEmpty);

    result.push({
      goodId,
      productionPerDay: acc.production,
      consumptionPerDay: acc.consumption,
      netPerDay,
      currentStock,
      daysUntilEmpty,
      contributingBuildings: acc.buildings,
      severity,
    });
  }

  // --- Step 5: Sort descending by consumptionPerDay (A3) ---
  result.sort((a, b) => b.consumptionPerDay - a.consumptionPerDay);

  return result;
}
