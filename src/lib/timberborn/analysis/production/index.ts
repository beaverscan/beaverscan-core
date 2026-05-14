// Public facade for the production analysis bounded context.
//
// ## i18n keys produced
//
// Keys are sub-keys (no namespace prefix). The UI layer resolves them within
// the "dashboard.production" namespace via useTranslations("dashboard.production").
// UI engineer must provide translations for all keys listed below.
//
// | Key                               | Params                        | Severity |
// |-----------------------------------|-------------------------------|----------|
// | recommendations.criticalShortage  | good: string, days: number    | critical |
// | recommendations.lowMargin         | good: string, days: number    | warning  |
// | recommendations.idleNoWorker      | count: number                 | warning  |
// | recommendations.powerDeficit      | count: number                 | warning  |
// | recommendations.allGood           | (none)                        | ok       |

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
