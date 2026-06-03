// Shared per-capita consumption constants for analysis modules.
//
// NOTE: These values are game constants, NOT stored in the save file.
// They must be sourced externally (wiki, game Specifications JSON, or community data).
// See docs/catalog-data-sources.md for the recommended approach.
//
// WHAT THE SAVE CONFIRMS:
//   - Adult/child/bot differentiation: CONFIRMED structurally. The save has separate
//     Template values ("BeaverAdult", "BeaverChild", "Bot.Folktails") which can be counted.
//   - Whether consumption differs per type: NOT derivable from save alone.
//     The NeedManager component stores need state but not the consumption rate constant.
//   - Working hours: CONFIRMED via WorkingHoursManager.WorkedPartOfDay = 0.6666667
//     (2/3 of day = 16h if the game day = 24h conceptual hours). Consistent across all
//     tested 1.0 saves (both early day 53 and late day 510).
//
// SOURCE for consumption values: https://timberborn.wiki.gg/wiki/Thirst and wiki.gg/Food.
// Authoritative source would be game Specifications JSON (see docs/catalog-data-sources.md).
// Wiki values used here as best-available until Specifications are parsed.
//
// Child vs Adult differentiation:
//   Wiki states children consume food/water at the same rate as adults in Timberborn 1.0.
//   This is NOT confirmed from the save (rates not stored there) — wiki is the source.

/** Adult beaver food consumption in goods/day. Source: wiki.gg */
export const ADULT_FOOD_PER_DAY = 2.67;

/** Adult beaver water consumption in goods/day. Source: wiki.gg */
export const ADULT_WATER_PER_DAY = 2.12;

/**
 * Child beaver food consumption in goods/day.
 * Per wiki: same as adult in Timberborn 1.0.
 * Not derivable from save. See docs/catalog-data-sources.md.
 */
export const CHILD_FOOD_PER_DAY = 2.67;

/**
 * Child beaver water consumption in goods/day.
 * Per wiki: same as adult in Timberborn 1.0.
 * Not derivable from save. See docs/catalog-data-sources.md.
 */
export const CHILD_WATER_PER_DAY = 2.12;

/** Bot food consumption per day. Bots do not eat. */
export const BOT_FOOD_PER_DAY = 0;

/** Bot water consumption per day. Bots do not drink. */
export const BOT_WATER_PER_DAY = 0;

/**
 * Working fraction of a day for beaver workplaces.
 * CONFIRMED from save: WorkingHoursManager.WorkedPartOfDay = 0.6666667 in all tested 1.0 saves.
 * 2/3 of a conceptual 24h day = 16 hours.
 * Bot workplaces operate 24h/day (WorkedPartOfDay = 1.0 for bot-staffed buildings —
 * not yet confirmed from a save with bot workplaces).
 * TODO: differentiate bot workplaces (24h) in a future iteration when bot buildings are confirmed.
 * See docs/catalog-data-sources.md for Specifications approach to confirm bot hours.
 */
export const DEFAULT_BEAVER_WORK_HOURS = 16;

/**
 * The WorkedPartOfDay fraction confirmed from WorkingHoursManager.WorkedPartOfDay in 1.0 saves.
 * Use this to compute cycleHours when reading directly from a WorldFile.
 */
export const WORKED_PART_OF_DAY = 2 / 3;
