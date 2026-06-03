// Builds the mechanical power network graph from a WorldFile.
//
// Timberborn 1.0 confirmed schema (real 1.0.13.0 save, 20,258 entities):
//   - Power data is NOT stored in entity Components (no MechanicalNode component).
//   - Power values are purely catalog/template-defined (see world/power.ts).
//   - Power buildings are identified by template name only.
//   - No explicit network topology is stored in the save.
//   - PowerShaft / VerticalPowerShaft entities each occupy exactly ONE tile.
//   - Power building footprints are IMPLICIT (only origin stored), derived from
//     template size (see BUILDING_FOOTPRINT in world/power.ts).
//
// Network construction algorithm (tile-based Union-Find):
//
//   1. Collect all shaft tiles via getPowerShafts(world).
//      Each shaft entity contributes exactly 1 tile.
//
//   2. Collect all power building footprint tiles via getBuildingFootprintTiles()
//      for each node from getPowerNodes(world).
//      WaterWheels get a Z+1 axle tile so they can reach shafts one level above.
//      Other buildings get a bounding-box expansion = max(W,D)-1 in all 4 horizontal
//      directions, covering all orientations without orientation tracking.
//
//   3. Build a hash-grid tile → entity-index map.
//      Entities with overlapping or 6-adjacent tiles are in the same network.
//
//   4. Union-Find (path-compressed, union-by-rank) over entity indices:
//      a. Merge all entities sharing the same tile (co-located, e.g. shaft at building edge).
//      b. Merge all entities whose tiles are 6-adjacent (Manhattan-1 on exactly one axis).
//
//      reason: O(T × 6) where T = total tiles across all entities.
//      For the real 1.0.13.0 save: ~1545 shafts + ~313 buildings × avg 9 tiles ≈ 4400 tiles.
//      At 6 neighbours per tile: ~26,400 lookups in the hash-grid → well under 500ms.
//
//   5. Shaft entities are used ONLY for connectivity bridging.
//      They do NOT appear as nodes in the final PowerNetwork.networks[].nodes[].
//      Only generator and consumer entities appear as nodes.
//
//   6. For each component with at least one power node: assign deterministic id
//      "network-<minEntityId>", classify nodes, sum totals, compute deficit / drought impact.
//
// Observed improvement on real 1.0.13.0 save (day 510, 780 beavers, 28,310 HP headroom):
//   BEFORE (origin-only adjacency, no shafts): 313 networks, 76 in deficit (all fictitious).
//   AFTER  (tile-based with shaft connectivity): 46 networks, 5 deficit networks.
//   Global headroom preserved: +28,310 HP (totalOutput - totalInput).

import type { WorldFile } from "../../types";
import { getPowerNodes, getPowerShafts, getBuildingFootprintTiles } from "../../world/power";
import { getCoordinates } from "../../world/coordinates";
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
    // Path compression (iterative)
    let root = x;
    while (this.parent[root] !== root) root = this.parent[root];
    while (this.parent[x] !== root) {
      const next = this.parent[x];
      this.parent[x] = root;
      x = next;
    }
    return root;
  }

  union(x: number, y: number): void {
    const rx = this.find(x);
    const ry = this.find(y);
    if (rx === ry) return;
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
// Tile key encoding
// ---------------------------------------------------------------------------

/** Encodes (X, Y, Z) into a single string key for use as a Map key. */
function tileKey(x: number, y: number, z: number): string {
  // reason: string concatenation is faster than template literals for hot paths.
  return `${x},${y},${z}`;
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
 * Builds power networks from all finished power-relevant building and shaft entities.
 *
 * Connectivity model (tile-based, confirmed against real 1.0.13.0 save):
 *
 *   1. Each PowerShaft / VerticalPowerShaft entity occupies exactly 1 tile.
 *      These tiles form the connective backbone of the network.
 *
 *   2. Each generator / consumer building occupies an implicit multi-tile footprint:
 *      - Origin tile (from BlockObject.Coordinates) always included.
 *      - Additional tiles in a bounding box of radius max(W,D)-1 in XY,
 *        plus Z+1 for WaterWheels (axle height).
 *      This covers all building orientations without orientation tracking.
 *
 *   3. Two entities belong to the same network when their tile sets share a tile
 *      (co-located, e.g. shaft placed at a building's edge tile) OR have tiles
 *      that are 6-adjacent (Manhattan distance 1 on exactly one axis).
 *
 *   4. Shafts serve as CONNECTIVE tissue only: they are NOT returned as nodes
 *      in PowerNetwork.nodes — only generators and consumers appear there.
 *
 *   5. Isolated components that contain only shaft tiles (no power node) are
 *      discarded from the output.
 *
 * Network id: deterministic "network-<minEntityId>" where minEntityId is the
 * lexicographically smallest entityId among the power nodes in the component.
 *
 * Returns [] when no finished power buildings exist.
 */
export function buildPowerNetworks(world: WorldFile): PowerNetwork[] {
  const rawNodes = getPowerNodes(world);
  if (rawNodes.length === 0) return [];

  const shaftTiles = getPowerShafts(world);

  // -------------------------------------------------------------------------
  // Phase 1: Assign indices to all entities that participate in connectivity.
  //
  // Index layout:
  //   [0 .. rawNodes.length - 1]                   → power nodes (gen/consumer)
  //   [rawNodes.length .. rawNodes.length + shaftTiles.length - 1] → shaft tiles
  //
  // Shaft entity IDs may repeat (each shaft is a separate entity at a single tile,
  // so shaft index == shaft entity, one-to-one).
  // -------------------------------------------------------------------------
  const nodeCount = rawNodes.length;
  const totalCount = nodeCount + shaftTiles.length;
  const uf = new UnionFind(totalCount);

  // Tile → list of entity indices that touch or own that tile.
  // reason: Map<string,number[]> allows O(1) lookup; total tiles ≈ 4 000-8 000 for typical saves.
  const tileToIndices = new Map<string, number[]>();

  function addTile(key: string, idx: number): void {
    let list = tileToIndices.get(key);
    if (list === undefined) {
      list = [];
      tileToIndices.set(key, list);
    }
    list.push(idx);
  }

  // -------------------------------------------------------------------------
  // Phase 2: Register shaft tiles (each shaft = 1 tile).
  // -------------------------------------------------------------------------
  for (let i = 0; i < shaftTiles.length; i++) {
    const shaft = shaftTiles[i];
    const idx = nodeCount + i;
    addTile(tileKey(shaft.coords.X, shaft.coords.Y, shaft.coords.Z), idx);
  }

  // -------------------------------------------------------------------------
  // Phase 3: Register power building footprint tiles.
  // -------------------------------------------------------------------------
  // Build entity map for coordinate lookup.
  const entityById = new Map<string, (typeof world.Entities)[number]>();
  if (Array.isArray(world.Entities)) {
    for (const e of world.Entities) {
      const entity = e as { Id: string };
      entityById.set(entity.Id, e);
    }
  }

  for (let i = 0; i < nodeCount; i++) {
    const node = rawNodes[i];
    const entity = entityById.get(node.entityId);
    if (entity === undefined) {
      // No entity found — origin unknown; register nothing (isolated node).
      continue;
    }

    const origin = getCoordinates(entity as Parameters<typeof getCoordinates>[0]);
    if (origin === null) {
      // No coordinates — isolated node (no connectivity tiles).
      continue;
    }

    const footprintTiles = getBuildingFootprintTiles(node.templateName, origin);
    for (const tile of footprintTiles) {
      addTile(tileKey(tile.X, tile.Y, tile.Z), i);
    }
  }

  // -------------------------------------------------------------------------
  // Phase 4: Union-Find merge pass.
  //
  // For each tile that has registered entities:
  //   a. Merge all entities sharing the same tile (co-located).
  //   b. For each of the 6 adjacent tiles, merge entities from this tile
  //      with entities from the adjacent tile.
  // -------------------------------------------------------------------------
  const directions: readonly [number, number, number][] = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
  ];

  for (const [key, indices] of tileToIndices) {
    // a. Merge co-located entities (same tile).
    for (let j = 1; j < indices.length; j++) {
      uf.union(indices[0], indices[j]);
    }

    // b. Merge with 6-adjacent tiles.
    // Parse key back to X,Y,Z for adjacency computation.
    const commaIdx1 = key.indexOf(",");
    const commaIdx2 = key.indexOf(",", commaIdx1 + 1);
    const x = parseInt(key.slice(0, commaIdx1), 10);
    const y = parseInt(key.slice(commaIdx1 + 1, commaIdx2), 10);
    const z = parseInt(key.slice(commaIdx2 + 1), 10);

    for (const [dx, dy, dz] of directions) {
      const adjKey = tileKey(x + dx, y + dy, z + dz);
      const adjIndices = tileToIndices.get(adjKey);
      if (adjIndices === undefined) continue;
      // Merge representative of this tile's indices with adjacent tile's indices.
      const repThis = uf.find(indices[0]);
      for (const adjIdx of adjIndices) {
        uf.union(repThis, adjIdx);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Phase 5: Group by component, keep only components that contain power nodes.
  // -------------------------------------------------------------------------
  const components = uf.getComponents();
  const networks: PowerNetwork[] = [];

  for (const [, memberIndices] of components) {
    // Separate power node indices from shaft indices.
    const powerIndices = memberIndices.filter((i) => i < nodeCount);
    if (powerIndices.length === 0) {
      // Component contains only shaft tiles — discard.
      continue;
    }

    // Deterministic network id: lexicographically smallest entityId among power nodes.
    const minEntityId = powerIndices
      .map((i) => rawNodes[i].entityId)
      .sort()
      .at(0)!;

    const nodes: PowerNetworkNode[] = powerIndices.map((i) => {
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
