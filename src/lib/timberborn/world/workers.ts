// Pure helper: reads worker assignment data from an Entity.
// Returns null when the WorkplaceWorkers component is absent or malformed.
// No exceptions thrown. No DOM access.

import type { Entity } from "../types";

export interface WorkersInfo {
  desired: number;
  assigned: number;
}

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads WorkplaceWorkers component from an entity.
 *
 * Tolerant narrowing:
 *   - Component key tried: "WorkplaceWorkers" only (TODO: verify exact key vs "Workers" or "Workplace").
 *   - DesiredWorkers: must be a number.
 *   - AssignedWorkers: accepted as string[] (array of entity IDs, length = count) OR number (direct count).
 *     If AssignedWorkers field is absent, assumes 0 assigned workers.
 *
 * Returns null when the component is absent or DesiredWorkers is not a number.
 */
export function getWorkers(entity: Entity): WorkersInfo | null {
  const components = entity.Components;
  if (!isPlainObject(components)) return null;

  const workplace = components["WorkplaceWorkers"];
  if (!isPlainObject(workplace)) return null;

  const desired = workplace["DesiredWorkers"];
  if (typeof desired !== "number") return null;

  const raw = workplace["AssignedWorkers"];

  let assigned: number;
  if (typeof raw === "number") {
    assigned = raw;
  } else if (Array.isArray(raw)) {
    assigned = raw.length;
  } else {
    // AssignedWorkers absent or unrecognized shape — treat as 0.
    assigned = 0;
  }

  return { desired, assigned };
}
