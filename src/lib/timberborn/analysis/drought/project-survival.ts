// Projects colony survival for the three drought scenarios (short, long, badtide).
// Pure function — no side effects, no DOM access, no throws.
//
// Drought assumption:
//   - Water production = 0 during drought (water wheels stop; pumps may still run but
//     reserves run down — we use the conservative model of 0 net water production).
//   - Food production = 0 during drought (fields dry up).
//   - Population consumption continues at the normal per-capita rate.
// This is the conservative model. A more precise model (pumps still running, etc.)
// is deferred to the premium tier.

import type { WorldFile } from "../../types";
import { getPopulation, getAllStocks } from "../../world";
import type { SurvivalProjection, ScenarioProjection, ScenarioKind } from "./types";
import {
  ADULT_FOOD_PER_DAY,
  ADULT_WATER_PER_DAY,
  CHILD_FOOD_PER_DAY,
  CHILD_WATER_PER_DAY,
  FOOD_GOOD_IDS,
  WATER_GOOD_ID,
  DEFAULT_SHORT_DROUGHT_DAYS,
  DEFAULT_LONG_DROUGHT_DAYS,
  DEFAULT_BADTIDE_DAYS,
} from "./constants";

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function marginPct(current: number, needed: number): number | null {
  if (needed === 0) return null;
  return ((current - needed) / needed) * 100;
}

/**
 * Computes the first day (1-based) within a drought where stock drops below 0.
 * Returns null if stock survives the full scenario.
 *
 * Formula: collapseDay = ceil(currentStock / dailyConsumption)
 * If collapseDay > lengthDays → null (survives).
 * If dailyConsumption === 0 → null (nothing consumed).
 */
function collapseDay(
  currentStock: number,
  dailyConsumption: number,
  lengthDays: number
): number | null {
  if (dailyConsumption <= 0) return null;
  const day = Math.ceil(currentStock / dailyConsumption);
  return day <= lengthDays ? day : null;
}

function buildProjection(
  kind: ScenarioKind,
  lengthDays: number,
  currentWater: number,
  currentFood: number,
  dailyWaterConsumption: number,
  dailyFoodConsumption: number
): ScenarioProjection {
  const waterNeeded = dailyWaterConsumption * lengthDays;
  const foodNeeded = dailyFoodConsumption * lengthDays;

  return {
    kind,
    lengthDays,
    waterNeeded,
    foodNeeded,
    currentWater,
    currentFood,
    waterMarginPct: marginPct(currentWater, waterNeeded),
    foodMarginPct: marginPct(currentFood, foodNeeded),
    waterCollapseDay: collapseDay(currentWater, dailyWaterConsumption, lengthDays),
    foodCollapseDay: collapseDay(currentFood, dailyFoodConsumption, lengthDays),
  };
}

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

/**
 * Projects colony survival across the three drought scenarios.
 *
 * Stock is read directly from entity inventories via getAllStocks.
 * Production balance is not needed here because all drought scenarios assume
 * production = 0 (conservative model). Future refinement may use balance to
 * identify which buildings continue producing during drought (e.g. pumps).
 *
 * All scenarios assume 0 production during the drought — the conservative model.
 * Only per-capita consumption continues.
 */
export function projectSurvival(world: WorldFile): SurvivalProjection {
  const pop = getPopulation(world);
  const allStocks = getAllStocks(world);

  // Current water stock.
  const currentWater = allStocks.get(WATER_GOOD_ID) ?? 0;

  // Current food stock: sum of all food goods.
  let currentFood = 0;
  for (const gId of FOOD_GOOD_IDS) {
    currentFood += allStocks.get(gId) ?? 0;
  }

  // Daily consumption rates.
  let dailyWaterConsumption = 0;
  let dailyFoodConsumption = 0;

  if (pop !== null) {
    dailyWaterConsumption =
      pop.adults * ADULT_WATER_PER_DAY + pop.children * CHILD_WATER_PER_DAY;
    dailyFoodConsumption =
      pop.adults * ADULT_FOOD_PER_DAY + pop.children * CHILD_FOOD_PER_DAY;
    // Bots: 0 food + 0 water — not added.
  }

  return {
    short: buildProjection(
      "short",
      DEFAULT_SHORT_DROUGHT_DAYS,
      currentWater,
      currentFood,
      dailyWaterConsumption,
      dailyFoodConsumption
    ),
    long: buildProjection(
      "long",
      DEFAULT_LONG_DROUGHT_DAYS,
      currentWater,
      currentFood,
      dailyWaterConsumption,
      dailyFoodConsumption
    ),
    badtide: buildProjection(
      "badtide",
      DEFAULT_BADTIDE_DAYS,
      currentWater,
      currentFood,
      dailyWaterConsumption,
      dailyFoodConsumption
    ),
  };
}
