// Classifies a mechanical power entity by its role in the network.
//
// Timberborn 1.0 confirmed schema (from real 1.0.13.0 save analysis):
//   - No runtime MechanicalNode component exists in entity data.
//   - Power roles are determined by template name alone.
//   - Template names in the save have a faction suffix: "WaterWheel.Folktails".
//   - Classification uses canonical names (suffix stripped) for lookup.
//
// Variable producers (output drops to 0 during drought/low-wind):
//   WaterWheel, LargeWaterWheel, WindTurbine, LargeWindTurbine
//
// Constant producers (always-on):
//   PowerWheel, LargePowerWheel, GeothermalEngine, SteamEngine
//
// Consumers: Gristmill, LumberMill, Smelter, GearWorkshop, Fermenter,
//            IndustrialLumberMill (plus future buildings)
//
// Unknown templates: classified by output/input values (fallback for mods/future patches).
// OCP: unknown templates fall through to the heuristic without breaking analysis.

import type { PowerNodeKind } from "./types";
import { isVariableProducer, stripFaction } from "../../world/power";

/**
 * Set of canonical template names whose power output is weather-dependent.
 * During drought, WaterWheels and LargeWaterWheels drop to 0.
 * During low-wind, WindTurbines output varies (modelled as 0 in drought scenarios
 * since the game pauses wind-dependent output during hazardous weather).
 *
 * Canonical names (no faction suffix) confirmed against Timberborn 1.0 save schema.
 */
const VARIABLE_PRODUCER_TEMPLATES: ReadonlySet<string> = new Set([
  "WaterWheel",
  "LargeWaterWheel",
  "WindTurbine",
  "LargeWindTurbine",
]);

/**
 * Set of canonical template names that are constant (always-on) producers.
 * Listed explicitly for clarity; unlisted templates fall through to heuristic.
 *
 * Canonical names (no faction suffix) confirmed against Timberborn 1.0 save schema.
 */
const CONSTANT_PRODUCER_TEMPLATES: ReadonlySet<string> = new Set([
  "PowerWheel",
  "LargePowerWheel",
  "GeothermalEngine",
  "SteamEngine",
]);

/**
 * Classifies a mechanical power entity given its template name, power input and output.
 *
 * The primary dispatch is by canonical template name (faction suffix stripped).
 * This handles the Timberborn 1.0 schema where power data is NOT stored in
 * entity Components — templates are the only classification signal.
 *
 * Additionally delegates to world/power.isVariableProducer() as a cross-check
 * for templates that may have been added in future patches.
 *
 * Classification rules (first match wins):
 *   1. Canonical name is in VARIABLE_PRODUCER_TEMPLATES → 'producer-variable'.
 *   2. Canonical name is in CONSTANT_PRODUCER_TEMPLATES → 'producer-constant'.
 *   3. isVariableProducer(templateName) === true → 'producer-variable' (mod/future template).
 *   4. output > 0, input === 0 (unknown generator by value) → 'producer-constant'.
 *   5. input > 0, output === 0 (consumer by value) → 'consumer'.
 *   6. Both zero or only input > 0 → 'consumer' (safe default).
 */
export function classifyNode(
  templateName: string,
  input: number,
  output: number
): PowerNodeKind {
  const canonical = stripFaction(templateName);

  if (VARIABLE_PRODUCER_TEMPLATES.has(canonical)) {
    return "producer-variable";
  }

  if (CONSTANT_PRODUCER_TEMPLATES.has(canonical)) {
    return "producer-constant";
  }

  // Cross-check with world/power module for any template added after this list.
  if (isVariableProducer(templateName)) {
    return "producer-variable";
  }

  // Value-based fallback for unknown / modded templates.
  if (output > 0) {
    return "producer-constant";
  }

  // Explicit consumer or fully inactive.
  return "consumer";
}
