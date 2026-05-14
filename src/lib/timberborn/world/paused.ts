// Pure helper: checks whether an entity is paused by the player.
// No exceptions thrown. No DOM access.

import type { Entity } from "../types";

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Returns true when the entity has a PausableBuilding (1.0) or Pausable (pre-1.0)
 * component with Paused === true.
 *
 * In Timberborn 1.0 the component key is "PausableBuilding". The legacy key
 * "Pausable" is tried as a fallback for pre-1.0 save compatibility.
 *
 * Defaults to false when the component is absent or Paused is not a boolean true.
 */
export function isPaused(entity: Entity): boolean {
  const components = entity.Components;
  if (!isPlainObject(components)) return false;

  // 1.0 key first, legacy fallback second.
  const pausable = components["PausableBuilding"] ?? components["Pausable"];
  if (!isPlainObject(pausable)) return false;

  return pausable["Paused"] === true;
}
