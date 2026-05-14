// Computes the aggregate power summary across all networks in the world.
//
// This is the top-level entry point for power analysis. It delegates network
// construction to buildPowerNetworks and aggregates the results.

import type { WorldFile } from "../../types";
import { buildPowerNetworks } from "./build-networks";
import type { PowerSummary } from "./types";

/**
 * Computes a PowerSummary across all mechanical power networks in the world.
 *
 * Aggregates:
 *   - totalOutput / totalInput / deficit: sum across all networks.
 *   - networksInDeficit: count of networks where hasDeficit === true.
 *   - networksInDeficitUnderDrought: count where droughtImpact.hasDeficitUnderDrought === true.
 *
 * Returns a summary with empty networks array and zero totals when no power nodes exist.
 */
export function computePowerSummary(world: WorldFile): PowerSummary {
  const networks = buildPowerNetworks(world);

  if (networks.length === 0) {
    return {
      networks: [],
      totalOutput: 0,
      totalInput: 0,
      deficit: 0,
      networksInDeficit: 0,
      networksInDeficitUnderDrought: 0,
    };
  }

  let totalOutput = 0;
  let totalInput = 0;
  let networksInDeficit = 0;
  let networksInDeficitUnderDrought = 0;

  for (const net of networks) {
    totalOutput += net.totalOutput;
    totalInput += net.totalInput;
    if (net.hasDeficit) networksInDeficit += 1;
    if (net.droughtImpact.hasDeficitUnderDrought) networksInDeficitUnderDrought += 1;
  }

  const deficit = totalInput - totalOutput;

  return {
    networks,
    totalOutput,
    totalInput,
    deficit,
    networksInDeficit,
    networksInDeficitUnderDrought,
  };
}
