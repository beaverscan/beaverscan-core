// Constants for drought scenario analysis.
// TODO: verify all duration defaults against real 1.0 game data.

export {
  ADULT_FOOD_PER_DAY,
  ADULT_WATER_PER_DAY,
  CHILD_FOOD_PER_DAY,
  CHILD_WATER_PER_DAY,
  BOT_FOOD_PER_DAY,
  BOT_WATER_PER_DAY,
} from "../_shared/consumption-rates";

export { FOOD_GOOD_IDS, WATER_GOOD_ID } from "../_shared/good-categories";

/**
 * Default duration of a short drought in days.
 * TODO: verify against real 1.0 game data — currently a commonly cited community value.
 */
export const DEFAULT_SHORT_DROUGHT_DAYS = 3;

/**
 * Default duration of a long drought in days.
 * TODO: verify against real 1.0 game data.
 */
export const DEFAULT_LONG_DROUGHT_DAYS = 8;

/**
 * Default duration of a badtide event in days.
 * No WeatherDurationService field for badtide duration is confirmed.
 * TODO: verify against real 1.0 game data.
 */
export const DEFAULT_BADTIDE_DAYS = 7;

/** Number of days in the stock projection timeline (A2). */
export const PROJECTION_DAYS = 30;
