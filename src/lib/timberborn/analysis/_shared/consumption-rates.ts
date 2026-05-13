// Shared per-capita consumption constants for analysis modules.
//
// reason: derived from https://timberborn.wiki.gg/wiki/Thirst — verify in-game
// with real 1.0 fixture (Folktails vs IronTeeth, child fraction).
//
// TODO: confirm adult vs child differentiation once real 1.0 fixtures are available.
// Currently using same rate for both adult and child beavers (conservative assumption).

/** Adult beaver food consumption in goods/day. */
export const ADULT_FOOD_PER_DAY = 2.67;

/** Adult beaver water consumption in goods/day. */
export const ADULT_WATER_PER_DAY = 2.12;

/**
 * Child beaver food consumption in goods/day.
 * Assumed equal to adult — TODO: verify child consumption rate with real fixture.
 */
export const CHILD_FOOD_PER_DAY = 2.67;

/**
 * Child beaver water consumption in goods/day.
 * Assumed equal to adult — TODO: verify child consumption rate with real fixture.
 */
export const CHILD_WATER_PER_DAY = 2.12;

/** Bot food consumption per day. Bots do not eat. */
export const BOT_FOOD_PER_DAY = 0;

/** Bot water consumption per day. Bots do not drink. */
export const BOT_WATER_PER_DAY = 0;

/**
 * Default working hours per day for a beaver workplace.
 * Used in the output rate formula: outputsPerDay = (amount / cycleHours) * workHours * workerRatio.
 *
 * TODO: verify — 16h is the commonly cited value for Timberborn working day.
 * Note: bot workplaces operate 24h/day. In week 5-6 all buildings use 16h for simplicity.
 * TODO: differentiate bot workplaces (24h) in a future iteration.
 */
export const DEFAULT_BEAVER_WORK_HOURS = 16;
