// Classifies a mechanical power entity by its role in the network.
//
// Variable producers (output drops to 0 during drought):
//   WaterWheel, LargeWaterWheel, WindMill
//   TODO-verify: exact PascalCase TemplateName casing against real 1.0 fixtures.
//
// Constant producers (always-on):
//   PowerWheel, EngineHouse, Hamsterwheel
//   TODO-verify: exact PascalCase TemplateName casing against real 1.0 fixtures.
//
// Unknown templates: classified as producer-constant when output > 0,
// consumer when input > 0, and consumer as the safe default otherwise.

import type { PowerNodeKind } from "./types";

/**
 * Set of template names whose power output is weather-dependent.
 * During drought, their output effectively drops to 0.
 * TODO-verify: casing and completeness against real 1.0 fixtures.
 */
const VARIABLE_PRODUCER_TEMPLATES: ReadonlySet<string> = new Set([
  "WaterWheel",
  "LargeWaterWheel",
  "WindMill",
]);

/**
 * Set of template names that are constant (always-on) producers.
 * Listed explicitly for clarity; unlisted templates fall through to heuristic.
 * TODO-verify: casing and completeness against real 1.0 fixtures.
 */
const CONSTANT_PRODUCER_TEMPLATES: ReadonlySet<string> = new Set([
  "PowerWheel",
  "EngineHouse",
  "Hamsterwheel",
]);

/**
 * Classifies a mechanical power entity given its template name, power input and output.
 *
 * Classification rules (first match wins):
 *   1. Template is in VARIABLE_PRODUCER_TEMPLATES → 'producer-variable'.
 *   2. Template is in CONSTANT_PRODUCER_TEMPLATES → 'producer-constant'.
 *   3. Both output > 0 and input > 0 (dual entity) → treat as producer of appropriate kind:
 *      - If template is variable → 'producer-variable'; else → 'producer-constant'.
 *   4. output > 0, input === 0 (unknown producer) → 'producer-constant' (safe default).
 *   5. input > 0, output === 0 (consumer) → 'consumer'.
 *   6. Both zero (inactive / decoration) → 'consumer' (safe default; no power role).
 */
export function classifyNode(
  templateName: string,
  input: number,
  output: number
): PowerNodeKind {
  if (VARIABLE_PRODUCER_TEMPLATES.has(templateName)) {
    return "producer-variable";
  }

  if (CONSTANT_PRODUCER_TEMPLATES.has(templateName)) {
    return "producer-constant";
  }

  // Dual entity (both input > 0 and output > 0): unknown template.
  // Treat as constant producer (conservative: we see it as a generator).
  if (output > 0) {
    return "producer-constant";
  }

  // Explicit consumer or fully inactive.
  return "consumer";
}
