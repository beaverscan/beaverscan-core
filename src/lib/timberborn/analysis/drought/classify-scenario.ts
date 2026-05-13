// Classifies the current weather cycle state and estimates upcoming drought durations.
// Pure function — no side effects, no DOM access, no throws.

import type { WorldFile } from "../../types";
import { getWeatherCycle } from "../../world";
import type { DroughtSummary, DroughtScenarioState } from "./types";
import {
  DEFAULT_LONG_DROUGHT_DAYS,
  DEFAULT_BADTIDE_DAYS,
} from "./constants";

/**
 * Reads the current weather cycle from the save and classifies it.
 *
 * Decision A1:
 *   - nextDrought.lengthDays: uses WeatherDurationService.DroughtDuration if present,
 *     else DEFAULT_LONG_DROUGHT_DAYS (isDefault: true).
 *   - nextBadtide.lengthDays: always DEFAULT_BADTIDE_DAYS (isDefault: true) —
 *     no singleton field for badtide duration is confirmed.
 *
 * When the WeatherDurationService singleton is absent, current state is all-null/false
 * and both scenario lengths use their defaults.
 */
export function classifyDroughtScenario(world: WorldFile): DroughtSummary {
  const weather = getWeatherCycle(world);

  if (weather === null) {
    const defaultState: DroughtScenarioState = {
      cycleDayNumber: null,
      cycleLength: null,
      daysRemaining: null,
      isDrought: false,
      isBadtide: false,
    };
    return {
      current: defaultState,
      nextDrought: { lengthDays: DEFAULT_LONG_DROUGHT_DAYS, isDefault: true },
      nextBadtide: { lengthDays: DEFAULT_BADTIDE_DAYS, isDefault: true },
    };
  }

  // Compute daysRemaining in the current drought.
  // Only meaningful when isDrought is true AND both droughtDuration and cycleDayNumber are known.
  let daysRemaining: number | null = null;
  if (
    weather.isDrought &&
    weather.droughtDuration !== null &&
    weather.cycleDayNumber !== null
  ) {
    const remaining = weather.droughtDuration - weather.cycleDayNumber;
    daysRemaining = remaining >= 0 ? remaining : 0;
  }

  const currentState: DroughtScenarioState = {
    cycleDayNumber: weather.cycleDayNumber,
    cycleLength: weather.cycleLength,
    daysRemaining,
    isDrought: weather.isDrought,
    isBadtide: weather.isBadtide,
  };

  // nextDrought: use DroughtDuration from save when available.
  const droughtLengthDays = weather.droughtDuration ?? DEFAULT_LONG_DROUGHT_DAYS;
  const droughtIsDefault = weather.droughtDuration === null;

  return {
    current: currentState,
    nextDrought: { lengthDays: droughtLengthDays, isDefault: droughtIsDefault },
    // Badtide duration: always default — no known singleton field.
    nextBadtide: { lengthDays: DEFAULT_BADTIDE_DAYS, isDefault: true },
  };
}
