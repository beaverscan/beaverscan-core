// Projects food and water stock over 30 days.
//
// Model policy (A2):
//   - Linear projection. The domain does NOT model rationing, behavioral changes,
//     or non-linear consumption dynamics.
//   - Days 1..DEFAULT_LONG_DROUGHT_DAYS: production = 0 (drought assumed active at start).
//   - Days (DEFAULT_LONG_DROUGHT_DAYS+1)..30: production restored at normal rate from balance.
//   - Stocks are clamped to 0 — they cannot go negative in the projection.
//
// "Normal production" for water: sum of productionPerDay for the Water good in balance.
// "Normal production" for food: sum of productionPerDay for all food goods in balance.

import type { WorldFile } from "../../types";
import { getPopulation, getAllStocks } from "../../world";
import type { ProductionBalance } from "../production/types";
import type { StockTimelinePoint } from "./types";
import {
  ADULT_FOOD_PER_DAY,
  ADULT_WATER_PER_DAY,
  CHILD_FOOD_PER_DAY,
  CHILD_WATER_PER_DAY,
  FOOD_GOOD_IDS,
  WATER_GOOD_ID,
  DEFAULT_LONG_DROUGHT_DAYS,
  PROJECTION_DAYS,
} from "./constants";

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function sumProductionForGoods(
  balance: ProductionBalance[],
  goodIds: readonly string[]
): number {
  const idSet = new Set(goodIds);
  let total = 0;
  for (const b of balance) {
    if (idSet.has(b.goodId)) {
      total += b.productionPerDay;
    }
  }
  return total;
}

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

/**
 * Projects water and food stock over 30 days using a linear model.
 *
 * Phase 1 (days 1..DEFAULT_LONG_DROUGHT_DAYS):
 *   No production. Only per-capita consumption deducted each day.
 *
 * Phase 2 (days DEFAULT_LONG_DROUGHT_DAYS+1..30):
 *   Normal production from the balance is added back alongside consumption.
 *
 * Stocks are clamped to 0 at each step (stock cannot go negative).
 *
 * NOTE: This is an intentionally simple linear model. It does not model:
 *   - Player rationing behaviour.
 *   - Non-linear consumption dynamics.
 *   - Intermittent droughts or weather changes mid-projection.
 * These are out of scope for the free tier (week 5-6).
 */
export function projectStock30Days(
  world: WorldFile,
  balance: ProductionBalance[]
): StockTimelinePoint[] {
  const allStocks = getAllStocks(world);
  const pop = getPopulation(world);

  // Starting stocks.
  let waterStock = allStocks.get(WATER_GOOD_ID) ?? 0;
  let foodStock = 0;
  for (const gId of FOOD_GOOD_IDS) {
    foodStock += allStocks.get(gId) ?? 0;
  }

  // Per-capita daily consumption.
  let dailyWaterConsumption = 0;
  let dailyFoodConsumption = 0;
  if (pop !== null) {
    dailyWaterConsumption =
      pop.adults * ADULT_WATER_PER_DAY + pop.children * CHILD_WATER_PER_DAY;
    dailyFoodConsumption =
      pop.adults * ADULT_FOOD_PER_DAY + pop.children * CHILD_FOOD_PER_DAY;
  }

  // Normal production from balance (used in phase 2).
  const normalWaterProduction = sumProductionForGoods(balance, [WATER_GOOD_ID]);
  const normalFoodProduction = sumProductionForGoods(balance, FOOD_GOOD_IDS);

  const points: StockTimelinePoint[] = [];

  for (let day = 1; day <= PROJECTION_DAYS; day++) {
    // In drought phase: no production.
    // After drought: production resumes.
    const isInDrought = day <= DEFAULT_LONG_DROUGHT_DAYS;
    const waterProduction = isInDrought ? 0 : normalWaterProduction;
    const foodProduction = isInDrought ? 0 : normalFoodProduction;

    waterStock = Math.max(0, waterStock + waterProduction - dailyWaterConsumption);
    foodStock = Math.max(0, foodStock + foodProduction - dailyFoodConsumption);

    points.push({ day, water: waterStock, food: foodStock });
  }

  return points;
}
