// Constants relevant to the production analysis bounded context.
// Re-exports the consumption and work-hour constants needed here.

export {
  ADULT_FOOD_PER_DAY,
  ADULT_WATER_PER_DAY,
  CHILD_FOOD_PER_DAY,
  CHILD_WATER_PER_DAY,
  BOT_FOOD_PER_DAY,
  BOT_WATER_PER_DAY,
  DEFAULT_BEAVER_WORK_HOURS,
} from "../_shared/consumption-rates";

export { FOOD_GOOD_IDS, WATER_GOOD_ID } from "../_shared/good-categories";

/** Days threshold below which a deficit becomes "critical" severity. */
export const CRITICAL_DAYS_THRESHOLD = 5;
