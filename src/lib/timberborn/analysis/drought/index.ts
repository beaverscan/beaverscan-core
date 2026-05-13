// Public facade for the drought analysis bounded context.
//
// ## i18n keys produced
//
// The drought domain functions do not currently emit i18n keys directly.
// The UI layer is expected to compose messages from the ScenarioProjection data
// (marginPct, collapseDay, etc.) using its own namespace keys.
//
// Suggested namespace for UI engineer: "dashboard.survival.*"
// Example keys the UI might produce from this data:
//   - dashboard.survival.willSurviveShort
//   - dashboard.survival.willNotSurviveLong       (params: collapseDay)
//   - dashboard.survival.waterMargin               (params: marginPct)
//   - dashboard.survival.foodMargin                (params: marginPct)
// These are suggestions only — the UI engineer decides the exact keys.

export type {
  ScenarioKind,
  DroughtScenarioState,
  DroughtSummary,
  ScenarioProjection,
  SurvivalProjection,
  StockTimelinePoint,
} from "./types";

export type { CatalogPort } from "./ports";
export { createCatalogPort } from "./ports";

export { classifyDroughtScenario } from "./classify-scenario";
export { projectSurvival } from "./project-survival";
export { projectStock30Days } from "./project-stock";
