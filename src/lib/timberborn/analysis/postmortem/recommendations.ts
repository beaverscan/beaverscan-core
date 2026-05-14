// Generates postmortem recommendations from the top-ranked hypotheses.
//
// ## i18n keys produced
//
// Keys are sub-keys (no namespace prefix). Resolved within postmortem UI namespace.
//
// | Key                               | Params                            |
// |-----------------------------------|-----------------------------------|
// | recommendations.buildMoreFarms    | (none)                            |
// | recommendations.buildWaterStorage | (none)                            |
// | recommendations.filterBadwater    | (none)                            |
// | recommendations.addConstantPower  | networksInDeficit: number         |
// | recommendations.monitorWellbeing  | (none)                            |
// | recommendations.colonyHealthy     | (none)                            |

import type { DeathHypothesis, PostmortemRecommendation } from "./types";

/** Maximum recommendations to return (keep player focused, decision §spec). */
const MAX_RECOMMENDATIONS = 4;

/** Minimum score to trigger a hypothesis-specific recommendation. */
const RECOMMENDATION_SCORE_THRESHOLD = 30;

/**
 * Suggests up to 4 postmortem recommendations from the top-ranked hypotheses.
 *
 * Maps each high-scoring hypothesis to a specific, actionable recommendation:
 *   starvation    → buildMoreFarms
 *   thirst        → buildWaterStorage
 *   badtide       → filterBadwater
 *   power-collapse → addConstantPower
 *   mass-leave    → monitorWellbeing
 *
 * Returns a single "colonyHealthy" recommendation when no hypothesis scores above
 * RECOMMENDATION_SCORE_THRESHOLD.
 */
export function suggestPostmortemRecommendations(
  hypotheses: DeathHypothesis[]
): PostmortemRecommendation[] {
  const recs: PostmortemRecommendation[] = [];

  for (const hypothesis of hypotheses) {
    if (recs.length >= MAX_RECOMMENDATIONS) break;
    if (hypothesis.score < RECOMMENDATION_SCORE_THRESHOLD) continue;

    switch (hypothesis.kind) {
      case "starvation":
        recs.push({
          i18nKey: "recommendations.buildMoreFarms",
          params: {},
        });
        break;
      case "thirst":
        recs.push({
          i18nKey: "recommendations.buildWaterStorage",
          params: {},
        });
        break;
      case "badtide":
        recs.push({
          i18nKey: "recommendations.filterBadwater",
          params: {},
        });
        break;
      case "power-collapse": {
        const networksInDeficit = hypothesis.params["networksInDeficit"];
        recs.push({
          i18nKey: "recommendations.addConstantPower",
          params: {
            networksInDeficit:
              typeof networksInDeficit === "number" ? networksInDeficit : 1,
          },
        });
        break;
      }
      case "mass-leave":
        recs.push({
          i18nKey: "recommendations.monitorWellbeing",
          params: {},
        });
        break;
    }
  }

  if (recs.length === 0) {
    recs.push({
      i18nKey: "recommendations.colonyHealthy",
      params: {},
    });
  }

  return recs;
}
