// Top-level facade for the analysis domain.
// Consumers (ui-engineer, qa-engineer) import from here.
//
// _shared/ is intentionally NOT re-exported: it is internal to the analysis domain.
// If a consumer needs consumption rates, they should use the production or drought APIs.
//
// Note: both production and drought define a CatalogPort interface (same shape, separate
// bounded contexts per ISP). At this facade level we export them with distinct names to
// avoid ambiguity. Callers that only need one context should import from the sub-module.

export type {
  Severity,
  ProductionBalanceBuilding,
  ProductionBalance,
  IdleCause,
  IdleBuilding,
  Recommendation,
} from "./production";

export type {
  CatalogPort as ProductionCatalogPort,
} from "./production";

export { createCatalogPort as createProductionCatalogPort } from "./production";

export {
  computeProductionBalance,
  detectIdleBuildings,
  suggestRecommendations,
} from "./production";

export type {
  ScenarioKind,
  DroughtScenarioState,
  DroughtSummary,
  ScenarioProjection,
  SurvivalProjection,
  StockTimelinePoint,
} from "./drought";

export type {
  CatalogPort as DroughtCatalogPort,
} from "./drought";

export { createCatalogPort as createDroughtCatalogPort } from "./drought";

export {
  classifyDroughtScenario,
  projectSurvival,
  projectStock30Days,
} from "./drought";
