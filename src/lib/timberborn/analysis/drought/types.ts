// Value Objects for the drought bounded context.
// Language: DroughtScenarioState, DroughtSummary, ScenarioKind, ScenarioProjection,
//           SurvivalProjection, StockTimelinePoint.

/** Discriminates between the three drought scenario lengths. */
export type ScenarioKind = "short" | "long" | "badtide";

/**
 * Current weather cycle state read directly from the WeatherDurationService singleton.
 * All numeric fields may be null when the singleton is absent or a field is malformed.
 */
export interface DroughtScenarioState {
  /** Day index within the current weather cycle (null if singleton absent). */
  cycleDayNumber: number | null;
  /** Total length of the current weather cycle in days (null if absent). */
  cycleLength: number | null;
  /**
   * Days remaining in the current drought (null if not in drought or duration unknown).
   * Derived as: droughtDuration - cycleDayNumber when both are known and isDrought is true.
   */
  daysRemaining: number | null;
  /** Whether a drought is currently active. */
  isDrought: boolean;
  /** Whether a badtide is currently active. */
  isBadtide: boolean;
}

/**
 * Summarizes the current and expected drought/badtide durations.
 */
export interface DroughtSummary {
  current: DroughtScenarioState;
  /**
   * Expected length of the next drought.
   * lengthDays comes from WeatherDurationService.DroughtDuration when available,
   * otherwise falls back to DEFAULT_LONG_DROUGHT_DAYS.
   */
  nextDrought: { lengthDays: number; isDefault: boolean };
  /**
   * Expected length of the next badtide.
   * Always defaults to DEFAULT_BADTIDE_DAYS — no singleton field known for this.
   * TODO: verify if the game exposes badtide duration in the save.
   */
  nextBadtide: { lengthDays: number; isDefault: boolean };
}

/**
 * Survival projection for a single drought scenario.
 * marginPct = (currentStock - needed) / needed * 100; null when needed === 0.
 * collapseDay = first day where stock < 0, null if the colony survives the scenario.
 */
export interface ScenarioProjection {
  kind: ScenarioKind;
  lengthDays: number;
  /** Total water units required to survive the drought at current per-capita rate. */
  waterNeeded: number;
  /** Total food units required to survive the drought at current per-capita rate. */
  foodNeeded: number;
  /** Current water stock at analysis time. */
  currentWater: number;
  /** Current food stock at analysis time (sum of all food goods). */
  currentFood: number;
  /**
   * (currentWater - waterNeeded) / waterNeeded * 100.
   * Positive = surplus, negative = would not survive. null when waterNeeded === 0.
   */
  waterMarginPct: number | null;
  /**
   * (currentFood - foodNeeded) / foodNeeded * 100.
   * Positive = surplus, negative = would not survive. null when foodNeeded === 0.
   */
  foodMarginPct: number | null;
  /**
   * Day within the drought (1..lengthDays) when water stock drops below 0.
   * null if water stock is sufficient for the full scenario.
   */
  waterCollapseDay: number | null;
  /**
   * Day within the drought (1..lengthDays) when food stock drops below 0.
   * null if food stock is sufficient for the full scenario.
   */
  foodCollapseDay: number | null;
}

/**
 * Container for all three scenario projections.
 */
export interface SurvivalProjection {
  short: ScenarioProjection;
  long: ScenarioProjection;
  badtide: ScenarioProjection;
}

/**
 * Single data point in a 30-day stock projection timeline.
 * Stocks are clamped to 0 (cannot go negative in the projection).
 */
export interface StockTimelinePoint {
  /** Day index (1..30). */
  day: number;
  /** Projected water stock at end of this day. */
  water: number;
  /** Projected food stock at end of this day (sum of all food goods). */
  food: number;
}
