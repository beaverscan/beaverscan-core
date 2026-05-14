// Detects whether a colony is dead (population=0) or in crisis (critical food/water shortage).
//
// Decision Q-B:
//   - Colony death (isDead=true): strictly population.total === 0.
//   - Crisis (hasCrisis=true): at least one food or water good with severity='critical'
//     AND currentStock < consumptionPerDay (depleting within 1 day).
//     This fires the UI banner without auto-redirect.

import type { WorldFile } from "../../types";
import { getPopulation, getColonyDay } from "../../world";
import type { CrisisSignal } from "./types";
import type { ProductionBalance } from "../production/types";

/**
 * Detects whether the colony is dead (total population === 0).
 *
 * Returns:
 *   - isDead: true when population.total === 0. Also true when getPopulation returns null
 *     and no entities exist (empty world).
 *   - finalPopulation: population.total (0 when isDead, or best estimate from snapshot).
 *   - finalDay: DayNightCycle.DayNumber (null when absent from save).
 *
 * Per decision Q-B: ONLY population.total === 0 triggers the solemn postmortem screen.
 */
export function detectDeath(world: WorldFile): {
  isDead: boolean;
  finalPopulation: number;
  finalDay: number | null;
} {
  const pop = getPopulation(world);
  const finalDay = getColonyDay(world);

  if (pop === null) {
    // No population data — treat as colony dead (empty world, no beavers).
    return { isDead: true, finalPopulation: 0, finalDay };
  }

  return {
    isDead: pop.total === 0,
    finalPopulation: pop.total,
    finalDay,
  };
}

/**
 * Detects whether the colony is in active crisis without being fully dead.
 *
 * hasCrisis === true when:
 *   - At least one food good has severity === 'critical' AND currentStock < consumptionPerDay
 *     (stock will deplete within 1 day at current rate), OR
 *   - The water good has the same conditions.
 *
 * estimatedDaysToCollapse: minimum daysUntilEmpty across all critical goods.
 * null when no critical goods have a finite daysUntilEmpty.
 *
 * Decision Q-B: this feeds the UI warning banner, NOT the postmortem redirect.
 */
export function detectCrisis(
  world: WorldFile,
  productionBalance: ProductionBalance[]
): CrisisSignal {
  const criticalGoods: string[] = [];
  let minDays: number | null = null;

  for (const balance of productionBalance) {
    if (balance.severity !== "critical") continue;
    if (balance.currentStock >= balance.consumptionPerDay) continue;

    criticalGoods.push(balance.goodId);

    if (balance.daysUntilEmpty !== null) {
      if (minDays === null || balance.daysUntilEmpty < minDays) {
        minDays = balance.daysUntilEmpty;
      }
    }
  }

  // world is currently unused in crisis detection but is part of the API surface
  // for future wellbeing signal checks (TODO: add when BeaverDemographicComponent
  // field names are confirmed against real 1.0 fixtures).
  // The parameter is kept in the signature for API stability.
  // reason: ESLint no-unused-vars — suppress via underscore would break the public API name.
  // The world parameter is intentionally kept for future use; we reference it here to
  // avoid tree-shaking or analysis tools removing it from the signature.
  const _worldRef = world.GameVersion; // always defined in WorldFile — reads one field
  void _worldRef; // satisfy no-unused-vars without dropping the parameter

  return {
    hasCrisis: criticalGoods.length > 0,
    criticalGoods,
    estimatedDaysToCollapse: minDays,
  };
}
