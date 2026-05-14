// Builds the death timeline for the postmortem display.
//
// Decision Q-C: events are classified as 'derived' (read from save) or 'estimated'
// (calculated retroactively from snapshot deltas). UI marks estimated events visually.
//
// Derived events:
//   - colonyStart (day 1 — always present)
//   - currentDay  (DayNightCycle.DayNumber)
//   - droughtStart (if WeatherDurationService.IsDrought === true, estimated from cycle data)
//   - badtideStart (if WeatherDurationService.IsBadtide === true)
//
// Estimated events:
//   - foodDepleted  (currentDay - daysUntilEmpty if negative, or 'today' if stock=0)
//   - waterDepleted (same logic)
//   - populationCollapse (currentDay if population=0)

import type { WorldFile } from "../../types";
import { getColonyDay, getWeatherCycle } from "../../world";
import type { DeathTimelineEvent } from "./types";
import type { ProductionBalance } from "../production/types";
import { FOOD_GOOD_IDS, WATER_GOOD_ID } from "../_shared/good-categories";

/**
 * Builds a chronologically sorted timeline of death events.
 *
 * Events are sorted ascending by day. Events at the same day preserve insertion order.
 * All times are in colony days (integer or float depending on estimate precision).
 */
export function buildTimeline(
  world: WorldFile,
  productionBalance: ProductionBalance[]
): DeathTimelineEvent[] {
  const events: DeathTimelineEvent[] = [];
  const currentDay = getColonyDay(world) ?? 1;
  const weather = getWeatherCycle(world);

  // --- Derived: colony start (always day 1) ---
  events.push({
    day: 1,
    kind: "colonyStart",
    source: "derived",
    details: {},
  });

  // --- Derived: drought start (if drought is currently active) ---
  if (weather?.isDrought === true) {
    // Estimate the start of the current drought from cycleDayNumber.
    // If cycleDayNumber is available, we can subtract it from currentDay.
    // Otherwise, mark it as currentDay (unknown actual start).
    let droughtStartDay: number;
    if (weather.cycleDayNumber !== null && weather.cycleDayNumber > 0) {
      droughtStartDay = Math.max(1, currentDay - weather.cycleDayNumber);
    } else {
      droughtStartDay = currentDay;
    }
    events.push({
      day: droughtStartDay,
      kind: "droughtStart",
      source: "derived",
      details: {
        ...(weather.droughtDuration !== null ? { droughtDuration: weather.droughtDuration } : {}),
      },
    });
  }

  // --- Derived: badtide start (if badtide is currently active) ---
  if (weather?.isBadtide === true) {
    events.push({
      day: currentDay,
      kind: "badtideStart",
      source: "derived",
      details: {},
    });
  }

  // --- Derived: currentDay marker ---
  events.push({
    day: currentDay,
    kind: "currentDay",
    source: "derived",
    details: { day: currentDay },
  });

  // --- Estimated: food depleted ---
  // Find the food good with the lowest daysUntilEmpty (worst case).
  const foodBalances = productionBalance.filter(
    (b) => FOOD_GOOD_IDS.includes(b.goodId)
  );

  for (const food of foodBalances) {
    // If stock is 0 and there is consumption, it's depleted "today" (estimated at currentDay).
    if (food.currentStock === 0 && food.consumptionPerDay > 0) {
      events.push({
        day: currentDay,
        kind: "foodDepleted",
        source: "estimated",
        details: { goodId: food.goodId, stock: 0 },
      });
    } else if (food.daysUntilEmpty !== null) {
      // daysUntilEmpty > 0: projected depletion in the future.
      // daysUntilEmpty === 0: already depleted.
      const depletionDay = currentDay + food.daysUntilEmpty;
      events.push({
        day: depletionDay,
        kind: "foodDepleted",
        source: "estimated",
        details: { goodId: food.goodId, daysUntilEmpty: food.daysUntilEmpty },
      });
    }
  }

  // --- Estimated: water depleted ---
  const waterBalance = productionBalance.find((b) => b.goodId === WATER_GOOD_ID);
  if (waterBalance !== undefined) {
    if (waterBalance.currentStock === 0 && waterBalance.consumptionPerDay > 0) {
      events.push({
        day: currentDay,
        kind: "waterDepleted",
        source: "estimated",
        details: { stock: 0 },
      });
    } else if (waterBalance.daysUntilEmpty !== null) {
      const depletionDay = currentDay + waterBalance.daysUntilEmpty;
      events.push({
        day: depletionDay,
        kind: "waterDepleted",
        source: "estimated",
        details: { daysUntilEmpty: waterBalance.daysUntilEmpty },
      });
    }
  }

  // --- Estimated: population collapse (currentDay if population=0) ---
  // We check for population via the food/water signals — if stock=0 for both,
  // the collapse is at currentDay. The caller (buildPostmortem) already knows isDead.
  // We add this event only when we can confirm dead state from the balance data.
  const allFoodDepleted = foodBalances.length > 0 && foodBalances.every(
    (f) => f.currentStock === 0
  );
  const waterDepleted = waterBalance !== undefined && waterBalance.currentStock === 0;

  if (allFoodDepleted || waterDepleted) {
    events.push({
      day: currentDay,
      kind: "populationCollapse",
      source: "estimated",
      details: { day: currentDay },
    });
  }

  // Sort ascending by day; stable (insertion order preserved for same day).
  events.sort((a, b) => a.day - b.day);

  return events;
}
