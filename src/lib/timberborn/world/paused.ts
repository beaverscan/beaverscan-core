// Pure helper: checks whether an entity is paused by the player.
// No exceptions thrown. No DOM access.

import type { Entity } from "../types";

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Returns true when the entity has a Pausable component with Paused === true.
 * Defaults to false when the component is absent or Paused is not a boolean true.
 *
 * Per decision D3: tolerant narrowing — absent component means not paused.
 * TODO: verify component key name ("Pausable") against real 1.0 fixtures.
 */
export function isPaused(entity: Entity): boolean {
  const components = entity.Components;
  if (!isPlainObject(components)) return false;

  const pausable = components["Pausable"];
  if (!isPlainObject(pausable)) return false;

  return pausable["Paused"] === true;
}
