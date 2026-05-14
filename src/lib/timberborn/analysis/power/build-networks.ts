// Builds the mechanical power network graph from a WorldFile.
//
// Algorithm (decision Q-A):
//   1. Read all power nodes from world/power.ts (getPowerNodes).
//   2. For each node, resolve coordinates via world/coordinates.ts (getCoordinates).
//      Nodes without coordinates form isolated single-node networks (TODO-verify).
//   3. Partition into connected components using Union-Find (path-compressed, union-by-rank)
//      over 6-adjacency (areAdjacent6). O(n * alpha(n)) ≈ O(n) for typical saves.
//      reason: O(n^2) pre-scan for pairs is acceptable for n < 5000 nodes (typical save
//      has < 500 power nodes). If profiling reveals n > 5000, switch to spatial grid index.
//   4. For each component: assign deterministic id ("network-<minEntityId>"), classify
//      each node (classifyNode), sum totalOutput/totalInput, compute deficit, drought impact.

import type { WorldFile, Entity } from "../../types";
import { getPowerNodes } from "../../world/power";
import { getCoordinates, areAdjacent6 } from "../../world/coordinates";
import type { Coords } from "../../world/coordinates";
import { classifyNode } from "./classify-nodes";
import type { PowerNetwork, PowerNetworkNode, PowerDroughtImpact } from "./types";

// ---------------------------------------------------------------------------
// Union-Find (path-compressed, union-by-rank)
// ---------------------------------------------------------------------------

class UnionFind {
  private readonly parent: number[];
  private readonly rank: number[];

  constructor(size: number) {
    this.parent = Array.from({ length: size }, (_, i) => i);
    this.rank = new Array(size).fill(0) as number[];
  }

  find(x: number): number {
    // Path compression
    if (this.parent[x] !== x) {
      this.parent[x] = this.find(this.parent[x]);
    }
    return this.parent[x];
  }

  union(x: number, y: number): void {
    const rx = this.find(x);
    const ry = this.find(y);
    if (rx === ry) return;
    // Union by rank
    if (this.rank[rx] < this.rank[ry]) {
      this.parent[rx] = ry;
    } else if (this.rank[rx] > this.rank[ry]) {
      this.parent[ry] = rx;
    } else {
      this.parent[ry] = rx;
      this.rank[rx] += 1;
    }
  }

  getComponents(): Map<number, number[]> {
    const components = new Map<number, number[]>();
    for (let i = 0; i < this.parent.length; i++) {
      const root = this.find(i);
      if (!components.has(root)) components.set(root, []);
      components.get(root)!.push(i);
    }
    return components;
  }
}

// ---------------------------------------------------------------------------
// Drought impact computation
// ---------------------------------------------------------------------------

function computeDroughtImpact(
  nodes: PowerNetworkNode[],
  totalInput: number
): PowerDroughtImpact {
  let totalOutputUnderDrought = 0;
  let variableNodeCount = 0;

  for (const node of nodes) {
    if (node.kind === "producer-constant") {
      totalOutputUnderDrought += node.output;
    } else if (node.kind === "producer-variable") {
      variableNodeCount += 1;
      // Variable producers drop to 0 during drought — excluded from sum.
    }
  }

  const deficitUnderDrought = totalInput - totalOutputUnderDrought;
  return {
    totalOutputUnderDrought,
    deficitUnderDrought,
    hasDeficitUnderDrought: deficitUnderDrought > 0,
    variableNodeCount,
  };
}

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

/**
 * Builds power networks from all MechanicalNode entities in the world.
 *
 * Two nodes belong to the same network when their coordinates are 6-adjacent
 * (Manhattan distance === 1 on exactly one axis). Nodes without coordinates
 * are placed in their own isolated single-node network.
 *
 * Network id is deterministic: "network-<minEntityId>" where minEntityId is the
 * lexicographically smallest entityId in the component. This ensures consistent
 * ids across multiple calls with the same input (useful for tests and debugging).
 *
 * Returns [] when no entities have a MechanicalNode component.
 *
 * TODO-verify: adjacency rule with real 1.0 fixture (decision Q-A).
 */
export function buildPowerNetworks(world: WorldFile): PowerNetwork[] {
  const rawNodes = getPowerNodes(world);
  if (rawNodes.length === 0) return [];

  // Resolve entity objects for coordinate lookup.
  // We need the full Entity to call getCoordinates. Build an entity map for O(1) access.
  const entities = world.Entities;
  const entityById = new Map<string, Entity>();
  if (Array.isArray(entities)) {
    for (const e of entities) {
      const entity = e as Entity;
      entityById.set(entity.Id, entity);
    }
  }

  // Build coordinate list parallel to rawNodes.
  const coordsList: (Coords | null)[] = rawNodes.map((n) => {
    const entity = entityById.get(n.entityId);
    if (entity === undefined) return null;
    return getCoordinates(entity);
  });

  // Union-Find over node indices.
  const n = rawNodes.length;
  const uf = new UnionFind(n);

  // reason: O(n^2) pair scan is acceptable for typical saves (< 500 power nodes).
  // If n grows beyond 5000, a spatial grid index would reduce this to O(n * k)
  // where k is the typical neighbourhood size (small constant).
  for (let i = 0; i < n; i++) {
    const ci = coordsList[i];
    if (ci === null) continue; // isolated node — stays in its own component
    for (let j = i + 1; j < n; j++) {
      const cj = coordsList[j];
      if (cj === null) continue;
      if (areAdjacent6(ci, cj)) {
        uf.union(i, j);
      }
    }
  }

  // Group by component and build PowerNetwork objects.
  const components = uf.getComponents();
  const networks: PowerNetwork[] = [];

  for (const [, indices] of components) {
    // Deterministic network id: lexicographically smallest entityId in component.
    const minEntityId = indices
      .map((i) => rawNodes[i].entityId)
      .sort()
      .at(0)!;

    const nodes: PowerNetworkNode[] = indices.map((i) => {
      const raw = rawNodes[i];
      return {
        entityId: raw.entityId,
        templateName: raw.templateName,
        kind: classifyNode(raw.templateName, raw.input, raw.output),
        output: raw.output,
        input: raw.input,
      };
    });

    let totalOutput = 0;
    let totalInput = 0;
    for (const node of nodes) {
      totalOutput += node.output;
      if (node.input > 0) totalInput += node.input;
    }

    const deficit = totalInput - totalOutput;
    const hasDeficit = deficit > 0;
    const droughtImpact = computeDroughtImpact(nodes, totalInput);

    networks.push({
      id: `network-${minEntityId}`,
      nodes,
      totalOutput,
      totalInput,
      deficit,
      hasDeficit,
      droughtImpact,
    });
  }

  return networks;
}
