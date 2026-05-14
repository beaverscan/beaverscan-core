// Public facade for the power analysis bounded context.
//
// ## i18n keys produced
//
// The power domain functions do not emit i18n keys directly.
// PowerSummary and PowerNetwork expose numeric data (deficit, networksInDeficit,
// droughtImpact) that the UI layer combines with its own namespace keys to compose
// messages. No recommendations are emitted here — the UI engineer decides how to
// present drought impact and deficit warnings using these pure values.
//
// Suggested namespace for UI engineer: "dashboard.power.*"
// Example keys the UI might produce from this data:
//   - dashboard.power.networkDeficit      (params: networkId, deficit)
//   - dashboard.power.droughtRisk         (params: variableNodeCount)
//   - dashboard.power.allGood
// These are suggestions only — the UI engineer decides the exact keys.

export type {
  PowerNodeKind,
  PowerNetworkNode,
  PowerDroughtImpact,
  PowerNetwork,
  PowerSummary,
} from "./types";

export { classifyNode } from "./classify-nodes";
export { buildPowerNetworks } from "./build-networks";
export { computePowerSummary } from "./compute-balance";
