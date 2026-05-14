// Generates actionable recommendations from production balance and idle building data.
//
// Rules:
//   1. Critical shortage (any balance with severity === 'critical').
//   2. Low margin (any balance with severity === 'warning').
//   3. Too many idle buildings with no-worker cause.
//   4. Power deficit (any idle building with no-power cause).
//   5. All good (no issues found).
//
// Returns at most 5 recommendations (3-5 rule from the spec).
// Emits i18n keys + params only — no translated strings.
// Keys documented in index.ts under "## i18n keys produced".

import type { ProductionBalance, IdleBuilding, Recommendation } from "./types";

/** Minimum idle-no-worker count to trigger the consolidated warning. */
const IDLE_NO_WORKER_THRESHOLD = 3;

/** Rounds a number to at most 2 decimals — keeps i18n messages readable. */
function roundToTwoDecimals(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Suggests actionable recommendations for the player based on analysis results.
 *
 * Returns 1–5 Recommendation objects with i18n keys and severity.
 * Returns a single "allGood" recommendation when no issues are detected.
 *
 * NOTE: catalog is not currently used but will be needed by future rules that
 * look up building display names. Pass createCatalogPort() at call site.
 * TODO: add catalog parameter when a rule requires a building name lookup.
 */
export function suggestRecommendations(
  balance: ProductionBalance[],
  idle: IdleBuilding[]
): Recommendation[] {
  const recs: Recommendation[] = [];

  // --- Rule 1: Critical shortages ---
  const critical = balance.filter((b) => b.severity === "critical");
  for (const b of critical) {
    recs.push({
      i18nKey: "recommendations.criticalShortage",
      params: {
        good: b.goodId,
        days: roundToTwoDecimals(b.daysUntilEmpty ?? 0),
      },
      severity: "critical",
    });
    if (recs.length >= 3) break; // Cap: don't overwhelm with critical messages alone.
  }

  // --- Rule 2: Low margin warnings (only if we still have room) ---
  if (recs.length < 5) {
    const warnings = balance.filter((b) => b.severity === "warning");
    for (const w of warnings) {
      recs.push({
        i18nKey: "recommendations.lowMargin",
        params: {
          good: w.goodId,
          days: roundToTwoDecimals(w.daysUntilEmpty ?? 0),
        },
        severity: "warning",
      });
      if (recs.length >= 4) break;
    }
  }

  // --- Rule 3: Many idle buildings with no-worker ---
  if (recs.length < 5) {
    const noWorkerCount = idle.filter((b) => b.cause === "no-worker").length;
    if (noWorkerCount >= IDLE_NO_WORKER_THRESHOLD) {
      recs.push({
        i18nKey: "recommendations.idleNoWorker",
        params: { count: noWorkerCount },
        severity: "warning",
      });
    }
  }

  // --- Rule 4: Power deficit ---
  if (recs.length < 5) {
    const noPowerCount = idle.filter((b) => b.cause === "no-power").length;
    if (noPowerCount > 0) {
      recs.push({
        i18nKey: "recommendations.powerDeficit",
        params: { count: noPowerCount },
        severity: "warning",
      });
    }
  }

  // --- Rule 5: All good ---
  if (recs.length === 0) {
    recs.push({
      i18nKey: "recommendations.allGood",
      params: {},
      severity: "ok",
    });
  }

  return recs;
}
