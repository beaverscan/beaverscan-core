// Pure helper: reads worker assignment data from an Entity.
// In Timberborn 1.0 the component key is "Workplace" (not "WorkplaceWorkers").
// AssignedWorkers does NOT exist in the component — assigned count must be
// derived by cross-referencing Worker.Workplace on every BeaverAdult/Bot entity.
// No exceptions thrown. No DOM access.

import type { Entity, WorldFile } from "../types";

export interface WorkersInfo {
  desired: number;
  assigned: number;
}

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Builds a Map<workplaceEntityId, assignedWorkerCount> by scanning all entities
 * for a Worker component whose Workplace field references a workplace entity ID.
 *
 * This is the only way to know assigned counts in 1.0 saves — the Workplace
 * component itself only carries DesiredWorkers.
 *
 * O(n) over all entities. Memoize the result if calling getWorkers() in a loop.
 */
export function buildWorkerIndex(world: WorldFile): Map<string, number> {
  const index = new Map<string, number>();
  const entities = world.Entities;
  if (!Array.isArray(entities)) return index;

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const components = entity.Components;
    if (!isPlainObject(components)) continue;

    const worker = components["Worker"];
    if (!isPlainObject(worker)) continue;

    const workplaceId = worker["Workplace"];
    if (typeof workplaceId !== "string" || workplaceId.length === 0) continue;

    index.set(workplaceId, (index.get(workplaceId) ?? 0) + 1);
  }

  return index;
}

/**
 * Reads Workplace component from an entity and returns desired/assigned worker counts.
 *
 * In Timberborn 1.0:
 *   - Component key: "Workplace" (NOT "WorkplaceWorkers")
 *   - Shape: { DesiredWorkers: number }
 *   - AssignedWorkers is NOT in this component. Pass a workerIndex (built via
 *     buildWorkerIndex) to get the real assigned count. When workerIndex is omitted,
 *     assigned defaults to 0 (degraded mode — safe but under-reports staffing).
 *
 * Legacy "WorkplaceWorkers" key is tried as fallback for pre-1.0 saves.
 *
 * Returns null when neither component is found or DesiredWorkers is not a number.
 */
export function getWorkers(
  entity: Entity,
  workerIndex?: Map<string, number>
): WorkersInfo | null {
  const components = entity.Components;
  if (!isPlainObject(components)) return null;

  // 1.0 key first, then legacy fallback.
  const workplace = components["Workplace"] ?? components["WorkplaceWorkers"];
  if (!isPlainObject(workplace)) return null;

  const desired = workplace["DesiredWorkers"];
  if (typeof desired !== "number") return null;

  // In 1.0, AssignedWorkers is not in the component. Use workerIndex if provided.
  let assigned: number;
  const rawAssigned = workplace["AssignedWorkers"];
  if (typeof rawAssigned === "number") {
    // Pre-1.0 shape: direct number
    assigned = rawAssigned;
  } else if (Array.isArray(rawAssigned)) {
    // Pre-1.0 shape: array of entity IDs
    assigned = rawAssigned.length;
  } else if (workerIndex !== undefined) {
    // 1.0 shape: look up via cross-referenced Worker components
    assigned = workerIndex.get(entity.Id) ?? 0;
  } else {
    // No workerIndex provided — degraded mode
    assigned = 0;
  }

  return { desired, assigned };
}
