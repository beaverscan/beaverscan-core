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
 * Reads WeatherDurationService singleton from the WorldFile.
 *
 * Returns null when the singleton is absent.
 * Individual numeric fields return null when the field is missing or not a finite number.
 * Boolean fields default to false when absent.
 *
 * TODO: verify singleton key name ("WeatherDurationService") and all field names
 * (CycleDayNumber, CycleLength, DroughtDuration, IsBadtide, IsDrought) against
 * real 1.0 fixtures.
 */
export function getWeatherCycle(world: WorldFile): WeatherCycle | null {
  const singletons = world.Singletons as Record<string, unknown>;
  const svc = singletons["WeatherDurationService"];

  if (!isPlainObject(svc)) return null;

  return {
    isDrought: svc["IsDrought"] === true,
    isBadtide: svc["IsBadtide"] === true,
    cycleDayNumber: toNumberOrNull(svc["CycleDayNumber"]),
    cycleLength: toNumberOrNull(svc["CycleLength"]),
    droughtDuration: toNumberOrNull(svc["DroughtDuration"]),
  };
}
