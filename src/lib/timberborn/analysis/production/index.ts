// Public facade for the production analysis bounded context.
//
// ## i18n keys produced
//
// All keys live under the "dashboard.production.recommendations" namespace.
// UI engineer must provide translations for all keys listed below.
//
// | Key                                                          | Params                        | Severity |
// |--------------------------------------------------------------|-------------------------------|----------|
// | dashboard.production.recommendations.criticalShortage        | good: string, days: number    | critical |
// | dashboard.production.recommendations.lowMargin               | good: string, days: number    | warning  |
// | dashboard.production.recommendations.idleNoWorker            | count: number                 | warning  |
// | dashboard.production.recommendations.powerDeficit            | count: number                 | warning  |
// | dashboard.production.recommendations.allGood                 | (none)                        | ok       |

export type {
  Severity,
  ProductionBalanceBuilding,
  ProductionBalance,
  IdleCause,
  IdleBuilding,
  Recommendation,
} from "./types";

export type { CatalogPort } from "./ports";
export { createCatalogPort } from "./ports";

export { computeProductionBalance } from "./compute-balance";
export { detectIdleBuildings } from "./detect-idle";
export { suggestRecommendations } from "./suggest-recommendations";
