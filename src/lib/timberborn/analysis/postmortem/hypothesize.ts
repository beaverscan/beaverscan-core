// Generates scored hypotheses for what caused (or is causing) the colony's death.
//
// Scoring rules (documented per spec):
//
//   starvation:
//     - food good with severity='critical' AND stock=0   → 90
//     - food good with severity='critical' AND stock>0   → 60
//     - food good with severity='warning'                → 30
//     - baseline (any food in balance)                   → 10
//     - badtide active: +20 bonus (badtide ruins food supply)
//
//   thirst:
//     - water good with severity='critical' AND stock=0  → 90
//     - water good with severity='critical' AND stock>0  → 60
//     - water good with severity='warning'               → 30
//     - baseline (water in balance)                      → 10
//     - badtide active: +20 bonus
//
//   badtide:
//     - badtide active in save → 60 base score
//     - combined with starvation/thirst critical         → +30 bonus (max 100)
//
//   power-collapse:
//     - networksInDeficit === 1 → 50
//     - networksInDeficit >= 2  → 70
//     - networksInDeficit >= 3  → 85 (severe)
//
//   mass-leave:
//     - No wellbeing signal available in v0 snapshot → score=0 (TODO when wellbeing data arrives).
//
// Results are sorted by score descending.

import type { WorldFile } from "../../types";
import { getWeatherCycle } from "../../world";
import type { DeathHypothesis } from "./types";
import type { ProductionBalance } from "../production/types";
import type { PowerSummary } from "../power/types";
import { FOOD_GOOD_IDS, WATER_GOOD_ID } from "../_shared/good-categories";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Scores and ranks hypotheses for colony death/crisis cause.
 *
 * Each hypothesis kind appears exactly once in the output (even at score=0).
 * Sorted by score descending.
 *
 * i18nKey convention: "hypotheses.<kind>" (sub-key, no namespace prefix).
 */
export function hypothesizeCauses(
  world: WorldFile,
  productionBalance: ProductionBalance[],
  powerSummary: PowerSummary
): DeathHypothesis[] {
  const weather = getWeatherCycle(world);
  const isBadtide = weather?.isBadtide === true;

  // ---------------------------------------------------------------------------
  // Starvation
  // ---------------------------------------------------------------------------
  const foodBalances = productionBalance.filter(
    (b) => FOOD_GOOD_IDS.includes(b.goodId)
  );

  let starvationScore = 0;
  let starvationParams: Record<string, string | number | boolean> = {};

  if (foodBalances.length > 0) {
    const criticalEmpty = foodBalances.filter(
      (b) => b.severity === "critical" && b.currentStock === 0
    );
    const criticalLow = foodBalances.filter(
      (b) => b.severity === "critical" && b.currentStock > 0
    );
    const warning = foodBalances.filter((b) => b.severity === "warning");

    if (criticalEmpty.length > 0) {
      starvationScore = 90;
      starvationParams = {
        goodId: criticalEmpty[0].goodId,
        stock: 0,
        daysUntilEmpty: 0,
      };
    } else if (criticalLow.length > 0) {
      starvationScore = 60;
      starvationParams = {
        goodId: criticalLow[0].goodId,
        daysUntilEmpty: criticalLow[0].daysUntilEmpty ?? 0,
      };
    } else if (warning.length > 0) {
      starvationScore = 30;
      starvationParams = {
        goodId: warning[0].goodId,
        daysUntilEmpty: warning[0].daysUntilEmpty ?? 0,
      };
    } else {
      starvationScore = 10;
    }

    if (isBadtide) starvationScore = clamp(starvationScore + 20, 0, 100);
  }

  // ---------------------------------------------------------------------------
  // Thirst
  // ---------------------------------------------------------------------------
  const waterBalance = productionBalance.find((b) => b.goodId === WATER_GOOD_ID);

  let thirstScore = 0;
  let thirstParams: Record<string, string | number | boolean> = {};

  if (waterBalance !== undefined) {
    if (waterBalance.severity === "critical" && waterBalance.currentStock === 0) {
      thirstScore = 90;
      thirstParams = { stock: 0, daysUntilEmpty: 0 };
    } else if (waterBalance.severity === "critical") {
      thirstScore = 60;
      thirstParams = { daysUntilEmpty: waterBalance.daysUntilEmpty ?? 0 };
    } else if (waterBalance.severity === "warning") {
      thirstScore = 30;
      thirstParams = { daysUntilEmpty: waterBalance.daysUntilEmpty ?? 0 };
    } else {
      thirstScore = 10;
    }

    if (isBadtide) thirstScore = clamp(thirstScore + 20, 0, 100);
  }

  // ---------------------------------------------------------------------------
  // Badtide
  // ---------------------------------------------------------------------------
  let badtideScore = 0;
  const badtideParams: Record<string, string | number | boolean> = {};

  if (isBadtide) {
    badtideScore = 60;
    const hasCritical =
      starvationScore >= 90 || thirstScore >= 90;
    if (hasCritical) {
      badtideScore = clamp(badtideScore + 30, 0, 100);
    }
  }

  // ---------------------------------------------------------------------------
  // Power collapse
  // ---------------------------------------------------------------------------
  let powerScore = 0;
  const powerParams: Record<string, string | number | boolean> = {};

  if (powerSummary.networksInDeficit >= 3) {
    powerScore = 85;
    powerParams["networksInDeficit"] = powerSummary.networksInDeficit;
  } else if (powerSummary.networksInDeficit >= 2) {
    powerScore = 70;
    powerParams["networksInDeficit"] = powerSummary.networksInDeficit;
  } else if (powerSummary.networksInDeficit === 1) {
    powerScore = 50;
    powerParams["networksInDeficit"] = 1;
  }

  // ---------------------------------------------------------------------------
  // Mass leave (wellbeing-based)
  // ---------------------------------------------------------------------------
  // TODO: add wellbeing signal once BeaverDemographicComponent is confirmed against
  // real 1.0 fixtures. For now, score=0 and the hypothesis is emitted at baseline.
  const massLeaveScore = 0;
  const massLeaveParams: Record<string, string | number | boolean> = {
    reason: "no-wellbeing-data",
  };

  // ---------------------------------------------------------------------------
  // Compose and rank
  // ---------------------------------------------------------------------------
  const hypotheses: DeathHypothesis[] = [
    {
      kind: "starvation",
      score: starvationScore,
      i18nKey: "hypotheses.starvation",
      params: starvationParams,
    },
    {
      kind: "thirst",
      score: thirstScore,
      i18nKey: "hypotheses.thirst",
      params: thirstParams,
    },
    {
      kind: "badtide",
      score: badtideScore,
      i18nKey: "hypotheses.badtide",
      params: badtideParams,
    },
    {
      kind: "power-collapse",
      score: powerScore,
      i18nKey: "hypotheses.power-collapse",
      params: powerParams,
    },
    {
      kind: "mass-leave",
      score: massLeaveScore,
      i18nKey: "hypotheses.mass-leave",
      params: massLeaveParams,
    },
  ];

  // Sort descending by score (stable: same score preserves insertion order).
  hypotheses.sort((a, b) => b.score - a.score);

  return hypotheses;
}
