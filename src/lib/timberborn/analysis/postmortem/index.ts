// Public facade for the postmortem analysis bounded context.
//
// ## i18n keys produced
//
// All keys are sub-keys (no namespace prefix). UI resolves them within
// the postmortem namespace via useTranslations("dashboard.postmortem") or similar.
//
// ### hypotheses.*
//
// | Key                      | Params                                          |
// |--------------------------|------------------------------------------------|
// | hypotheses.starvation    | goodId?: string, daysUntilEmpty?: number, stock?: number |
// | hypotheses.thirst        | daysUntilEmpty?: number, stock?: number         |
// | hypotheses.badtide       | (none)                                          |
// | hypotheses.power-collapse| networksInDeficit?: number                      |
// | hypotheses.mass-leave    | reason: string ("no-wellbeing-data" in v0)      |
//
// ### recommendations.*
//
// | Key                               | Params                            |
// |-----------------------------------|-----------------------------------|
// | recommendations.buildMoreFarms    | (none)                            |
// | recommendations.buildWaterStorage | (none)                            |
// | recommendations.filterBadwater    | (none)                            |
// | recommendations.addConstantPower  | networksInDeficit: number         |
// | recommendations.monitorWellbeing  | (none)                            |
// | recommendations.colonyHealthy     | (none)                            |

import type { WorldFile } from "../../types";
import type { ProductionBalance } from "../production/types";
import type { PowerSummary } from "../power/types";
import { detectDeath } from "./detect-death";
import { buildTimeline } from "./timeline";
import { hypothesizeCauses } from "./hypothesize";
import { suggestPostmortemRecommendations } from "./recommendations";
import type { Postmortem } from "./types";

export type {
  DeathHypothesisKind,
  EventSource,
  DeathTimelineEvent,
  DeathHypothesis,
  PostmortemRecommendation,
  Postmortem,
  CrisisSignal,
} from "./types";

export { detectDeath, detectCrisis } from "./detect-death";
export { buildTimeline } from "./timeline";
export { hypothesizeCauses } from "./hypothesize";
export { suggestPostmortemRecommendations } from "./recommendations";

/**
 * Orchestrates the full postmortem analysis pipeline.
 *
 * Steps:
 *   1. detectDeath — is colony dead?
 *   2. buildTimeline — reconstruct event timeline.
 *   3. hypothesizeCauses — score hypotheses.
 *   4. suggestPostmortemRecommendations — derive recommendations.
 *
 * The result is always populated (isDead may be false for living-colony analysis).
 * Consumers check isDead before rendering the full postmortem screen (decision Q-B).
 */
export function buildPostmortem(
  world: WorldFile,
  productionBalance: ProductionBalance[],
  powerSummary: PowerSummary
): Postmortem {
  const { isDead, finalPopulation, finalDay } = detectDeath(world);
  const timeline = buildTimeline(world, productionBalance);
  const hypotheses = hypothesizeCauses(world, productionBalance, powerSummary);
  const recommendations = suggestPostmortemRecommendations(hypotheses);

  return {
    isDead,
    finalDay,
    finalPopulation,
    timeline,
    hypotheses,
    recommendations,
  };
}
