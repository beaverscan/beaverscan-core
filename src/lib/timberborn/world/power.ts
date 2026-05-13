// Pure helpers: reads mechanical power data from entities and computes a global deficit heuristic.
// No exceptions thrown. No DOM access.
//
// TODO: per-network power analysis is deferred to week 7-8 (power module).
// This file provides a global-balance heuristic only.

import type { WorldFile, Entity } from "../types";

export interface PowerNode {
  entityId: string;
  templateName: string;
  /** Power consumed by this entity in Hamsterpower (hp). 0 for producers. */
  input: number;
  /** Power produced by this entity in Hamsterpower (hp). 0 for consumers. */
  output: number;
}

export interface PowerDeficit {
  /** Total Hamsterpower generated across all entities. */
  totalOutput: number;
  /** Total Hamsterpower consumed across all entities. */
  totalInput: number;
  /** totalInput - totalOutput. Positive value means there is a deficit. */
  deficit: number;
  /**
   * True when totalOutput < totalInput.
   * Used as a heuristic to flag buildings with MechanicalNode.PowerInput > 0
   * as potentially experiencing power starvation.
   *
   * TODO: per-network precision pending week 7-8 power module. This is a
   * global sum that ignores network topology. A network can be in deficit while
   * another has surplus.
   */
  hasDeficit: boolean;
}

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Extracts all entities that have a MechanicalNode component with valid power data.
 *
 * Returns [] when no entities have a MechanicalNode component or Entities is malformed.
 * TODO: verify component key name ("MechanicalNode") against real 1.0 fixtures.
 */
export function getPowerNodes(world: WorldFile): PowerNode[] {
  const entities = world.Entities;
  if (!Array.isArray(entities)) return [];

  const nodes: PowerNode[] = [];

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const components = entity.Components;
    if (!isPlainObject(components)) continue;

    const node = components["MechanicalNode"];
    if (!isPlainObject(node)) continue;

    const input = node["PowerInput"];
    const output = node["PowerOutput"];

    if (typeof input !== "number" || typeof output !== "number") continue;

    nodes.push({
      entityId: entity.Id,
      templateName: entity.TemplateName,
      input,
      output,
    });
  }

  return nodes;
}

/**
 * Computes a global power balance heuristic across all MechanicalNode entities.
 *
 * totalOutput = sum of PowerOutput for all nodes.
 * totalInput  = sum of PowerInput for all nodes with PowerInput > 0.
 * deficit     = totalInput - totalOutput (positive = shortfall).
 *
 * TODO: per-network precision pending week 7-8 power module.
 */
export function computeGlobalPowerDeficit(world: WorldFile): PowerDeficit {
  const nodes = getPowerNodes(world);

  let totalOutput = 0;
  let totalInput = 0;

  for (const node of nodes) {
    totalOutput += node.output;
    if (node.input > 0) {
      totalInput += node.input;
    }
  }

  const deficit = totalInput - totalOutput;
  return {
    totalOutput,
    totalInput,
    deficit,
    hasDeficit: totalOutput < totalInput,
  };
}
