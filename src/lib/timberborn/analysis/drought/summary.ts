/**
 * buildDroughtSummary — thin assembly helper used by the dashboard overview
 * and the survival page to obtain a DroughtSummary from a WorldFile.
 *
 * Extracted to avoid repeating the classifyDroughtScenario call in multiple
 * client components (DRY). The survival page also calls projectSurvival and
 * projectStock30Days which are not needed by the overview, so those remain
 * inline in survival-client.tsx.
 *
 * Pure function — no side effects, no throws.
 */

import type { WorldFile } from "../../types";
import { classifyDroughtScenario } from "./classify-scenario";
import type { DroughtSummary } from "./types";

export function buildDroughtSummary(world: WorldFile): DroughtSummary {
  return classifyDroughtScenario(world);
}
