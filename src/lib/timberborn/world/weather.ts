// Pure helper: reads weather / drought cycle data from the WorldFile.
// No exceptions thrown. No DOM access.

import type { WorldFile } from "../types";

export interface WeatherCycle {
  /** Whether a drought is currently active. */
  isDrought: boolean;
  /** Whether a badtide is currently active. */
  isBadtide: boolean;
  /** Day index within the current weather cycle, or null if unavailable. */
  cycleDayNumber: number | null;
  /** Total length of the current weather cycle in days, or null if unavailable. */
  cycleLength: number | null;
  /**
   * Duration of the drought portion of the cycle in days, or null if unavailable.
   * This is what decision A1 uses as "current drought duration" for scenario classification.
   */
  droughtDuration: number | null;
}

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Returns a number if the value is a finite number, null otherwise.
function toNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Reads hazardous weather state from the WorldFile.
 *
 * CONFIRMED in 1.0 saves: "WeatherDurationService" does NOT exist.
 * The correct 1.0 singleton is "HazardousWeatherService":
 *   { HazardousWeatherDuration: number, IsDrought: boolean }
 *
 * Badtide active state: "IsBadtide" is NOT in HazardousWeatherService.
 * In 1.0 saves badtide detection requires cross-referencing HazardousWeatherHistory.
 * This function returns isBadtide=false conservatively (badtide detection is out of scope
 * for MVP; implement via HazardousWeatherHistory when needed).
 *
 * cycleDayNumber and cycleLength are NOT in HazardousWeatherService in 1.0.
 * cycleDayNumber is derivable from DayNightCycle.DayNumber mod the cycle length
 * (requires TemperateWeatherDurationService for cycle length — non-trivial).
 * Both fields return null here; consumers should use GameCycleService.CycleDay instead.
 *
 * droughtDuration: HazardousWeatherService.HazardousWeatherDuration is the current
 * or upcoming drought duration in days.
 *
 * Falls back to legacy "WeatherDurationService" for pre-1.0 saves.
 *
 * Returns null when neither singleton is present.
 */
export function getWeatherCycle(world: WorldFile): WeatherCycle | null {
  const singletons = world.Singletons as Record<string, unknown>;

  // 1.0 path: HazardousWeatherService
  const hazardousSvc = singletons["HazardousWeatherService"];
  if (isPlainObject(hazardousSvc)) {
    return {
      isDrought: hazardousSvc["IsDrought"] === true,
      // Badtide state is not directly available in HazardousWeatherService in 1.0.
      // Full detection requires HazardousWeatherHistory cross-reference (future iteration).
      isBadtide: false,
      // Not available in HazardousWeatherService. Use GameCycleService.CycleDay instead.
      cycleDayNumber: null,
      cycleLength: null,
      droughtDuration: toNumberOrNull(hazardousSvc["HazardousWeatherDuration"]),
    };
  }

  // Pre-1.0 fallback: WeatherDurationService (old field names)
  const legacySvc = singletons["WeatherDurationService"];
  if (!isPlainObject(legacySvc)) return null;

  return {
    isDrought: legacySvc["IsDrought"] === true,
    isBadtide: legacySvc["IsBadtide"] === true,
    cycleDayNumber: toNumberOrNull(legacySvc["CycleDayNumber"]),
    cycleLength: toNumberOrNull(legacySvc["CycleLength"]),
    droughtDuration: toNumberOrNull(legacySvc["DroughtDuration"]),
  };
}
