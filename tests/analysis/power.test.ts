// Smoke tests for analysis/power: classifyNode, buildPowerNetworks, computePowerSummary.
// Full integration tests are added by qa-engineer in task #13.
// These tests exercise all code paths to keep coverage above the 85% threshold.

import { describe, it, expect } from "vitest";
import { classifyNode } from "@/lib/timberborn/analysis/power/classify-nodes";
import { buildPowerNetworks } from "@/lib/timberborn/analysis/power/build-networks";
import { computePowerSummary } from "@/lib/timberborn/analysis/power/compute-balance";
import type { PowerNodeKind } from "@/lib/timberborn/analysis/power/types";
import type { WorldFile } from "@/lib/timberborn/types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeWorld(entities: WorldFile["Entities"], singletons: Record<string, unknown> = {}): WorldFile {
  return {
    GameVersion: "1.0.13.1",
    // 1.0 schema: MapSize.Size.{X,Y} (nested)
    Singletons: { MapSize: { Size: { X: 16, Y: 16 } }, ...singletons } as WorldFile["Singletons"],
    Entities: entities,
  };
}

function makePowerEntity(
  id: string,
  templateName: string,
  powerInput: number,
  powerOutput: number,
  coords?: { X: number; Y: number; Z: number }
) {
  const components: Record<string, unknown> = {
    MechanicalNode: { PowerInput: powerInput, PowerOutput: powerOutput },
  };
  if (coords !== undefined) {
    components["BlockObject"] = { Coordinates: coords };
  }
  return { Id: id, Template: templateName, Components: components };
}

// ---------------------------------------------------------------------------
// classifyNode
// ---------------------------------------------------------------------------

describe("classifyNode", () => {
  it("classifies WaterWheel as producer-variable", () => {
    expect(classifyNode("WaterWheel", 0, 120)).toBe("producer-variable" satisfies PowerNodeKind);
  });

  it("classifies LargeWaterWheel as producer-variable", () => {
    expect(classifyNode("LargeWaterWheel", 0, 240)).toBe("producer-variable");
  });

  it("classifies WindMill as producer-variable", () => {
    expect(classifyNode("WindMill", 0, 80)).toBe("producer-variable");
  });

  it("classifies PowerWheel as producer-constant", () => {
    expect(classifyNode("PowerWheel", 0, 50)).toBe("producer-constant");
  });

  it("classifies EngineHouse as producer-constant", () => {
    expect(classifyNode("EngineHouse", 0, 300)).toBe("producer-constant");
  });

  it("classifies Hamsterwheel as producer-constant", () => {
    expect(classifyNode("Hamsterwheel", 0, 30)).toBe("producer-constant");
  });

  it("classifies LumberMill (consumer) as consumer", () => {
    expect(classifyNode("LumberMill", 40, 0)).toBe("consumer");
  });

  it("classifies unknown template with output>0 as producer-constant (safe default)", () => {
    expect(classifyNode("UnknownGenerator", 0, 100)).toBe("producer-constant");
  });

  it("classifies unknown template with input=0 output=0 as consumer (inactive)", () => {
    expect(classifyNode("SomeDecoration", 0, 0)).toBe("consumer");
  });

  it("classifies unknown template with both input>0 and output>0 as producer-constant", () => {
    // Dual entity (both sides non-zero) — treated as producer.
    expect(classifyNode("DualNode", 10, 20)).toBe("producer-constant");
  });
});

// ---------------------------------------------------------------------------
// buildPowerNetworks
// ---------------------------------------------------------------------------

describe("buildPowerNetworks", () => {
  it("returns empty array when no entities have MechanicalNode", () => {
    const world = makeWorld([
      { Id: "lodge-1", Template: "Lodge", Components: { BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } } } },
    ]);
    expect(buildPowerNetworks(world)).toHaveLength(0);
  });

  it("returns a single network for an isolated node (no coords)", () => {
    const world = makeWorld([
      makePowerEntity("gen-1", "WaterWheel", 0, 120),
      // No BlockObject coords — isolated node
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].nodes).toHaveLength(1);
    expect(networks[0].nodes[0].kind).toBe("producer-variable");
    expect(networks[0].totalOutput).toBe(120);
    expect(networks[0].totalInput).toBe(0);
    expect(networks[0].hasDeficit).toBe(false);
  });

  it("groups adjacent nodes into the same network", () => {
    // gen-1 at (0,0,0), consumer-1 at (1,0,0) — adjacent on X axis
    const world = makeWorld([
      makePowerEntity("gen-1", "PowerWheel", 0, 50, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("consumer-1", "LumberMill", 40, 0, { X: 1, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].nodes).toHaveLength(2);
    expect(networks[0].totalOutput).toBe(50);
    expect(networks[0].totalInput).toBe(40);
    expect(networks[0].hasDeficit).toBe(false);
  });

  it("creates separate networks for non-adjacent nodes", () => {
    // Two generators far apart — should be in separate networks
    const world = makeWorld([
      makePowerEntity("gen-1", "WaterWheel", 0, 120, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("gen-2", "WindMill", 0, 80, { X: 10, Y: 10, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(2);
  });

  it("detects deficit when input exceeds output in a network", () => {
    const world = makeWorld([
      makePowerEntity("gen-1", "PowerWheel", 0, 30, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("c-1", "LumberMill", 40, 0, { X: 1, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].hasDeficit).toBe(true);
    expect(networks[0].deficit).toBe(10); // 40 - 30
  });

  it("network id is deterministic (network-<minEntityId>)", () => {
    const world = makeWorld([
      makePowerEntity("aaa-gen", "PowerWheel", 0, 50, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("bbb-con", "LumberMill", 40, 0, { X: 1, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks[0].id).toBe("network-aaa-gen");
  });

  it("droughtImpact excludes variable producers from totalOutputUnderDrought", () => {
    // One variable + one constant producer, one consumer
    const world = makeWorld([
      makePowerEntity("ww-1", "WaterWheel", 0, 100, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("pw-1", "PowerWheel", 0, 50, { X: 1, Y: 0, Z: 0 }),
      makePowerEntity("lm-1", "LumberMill", 80, 0, { X: 2, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    const impact = networks[0].droughtImpact;
    // During drought: WaterWheel drops to 0, only PowerWheel (50) remains.
    expect(impact.totalOutputUnderDrought).toBe(50);
    expect(impact.deficitUnderDrought).toBe(30); // 80 - 50
    expect(impact.hasDeficitUnderDrought).toBe(true);
    expect(impact.variableNodeCount).toBe(1);
  });

  it("droughtImpact.hasDeficitUnderDrought is false when constant output covers input", () => {
    const world = makeWorld([
      makePowerEntity("ww-1", "WaterWheel", 0, 100, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("pw-1", "PowerWheel", 0, 200, { X: 1, Y: 0, Z: 0 }),
      makePowerEntity("lm-1", "LumberMill", 80, 0, { X: 2, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks[0].droughtImpact.hasDeficitUnderDrought).toBe(false);
    expect(networks[0].droughtImpact.totalOutputUnderDrought).toBe(200);
  });

  it("network with multiple variable nodes reports correct variableNodeCount and drought impact", () => {
    // 2 water wheels + 1 wind mill (all variable) + 1 constant + 1 consumer in one chain
    const world = makeWorld([
      makePowerEntity("ww-1", "WaterWheel", 0, 100, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("ww-2", "LargeWaterWheel", 0, 200, { X: 1, Y: 0, Z: 0 }),
      makePowerEntity("wm-1", "WindMill", 0, 80, { X: 2, Y: 0, Z: 0 }),
      makePowerEntity("pw-1", "PowerWheel", 0, 50, { X: 3, Y: 0, Z: 0 }),
      makePowerEntity("lm-1", "LumberMill", 300, 0, { X: 4, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    const impact = networks[0].droughtImpact;
    // Under drought: only PowerWheel (50) remains; all 3 variable nodes drop to 0
    expect(impact.variableNodeCount).toBe(3);
    expect(impact.totalOutputUnderDrought).toBe(50);
    // deficit = 300 (input) - 50 (constant output) = 250
    expect(impact.deficitUnderDrought).toBe(250);
    expect(impact.hasDeficitUnderDrought).toBe(true);
  });

  it("single isolated node with no coords forms a network-of-1", () => {
    const world = makeWorld([
      makePowerEntity("lone-1", "PowerWheel", 0, 50),
      // No coords — no BlockObject
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].nodes).toHaveLength(1);
    expect(networks[0].nodes[0].entityId).toBe("lone-1");
    expect(networks[0].totalOutput).toBe(50);
    expect(networks[0].totalInput).toBe(0);
    expect(networks[0].hasDeficit).toBe(false);
  });

  it("two separate networks with no shared adjacency coexist independently", () => {
    // Network A at X=0..1; Network B at X=100..101 — no contact
    const world = makeWorld([
      makePowerEntity("a-gen", "PowerWheel", 0, 60, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("a-con", "LumberMill", 40, 0, { X: 1, Y: 0, Z: 0 }),
      makePowerEntity("b-gen", "WaterWheel", 0, 80, { X: 100, Y: 0, Z: 0 }),
      makePowerEntity("b-con", "LumberMill", 120, 0, { X: 101, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(2);
    const netA = networks.find((n) => n.id === "network-a-con" || n.nodes.some((nd) => nd.entityId === "a-gen"))!;
    const netB = networks.find((n) => n.nodes.some((nd) => nd.entityId === "b-gen"))!;
    expect(netA.hasDeficit).toBe(false);
    expect(netB.hasDeficit).toBe(true);
    expect(netB.deficit).toBe(40); // 120 - 80
  });

  it("hasDeficit is false when totalInput === totalOutput (no deficit at exact balance)", () => {
    const world = makeWorld([
      makePowerEntity("gen-1", "PowerWheel", 0, 50, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("con-1", "LumberMill", 50, 0, { X: 1, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].totalOutput).toBe(50);
    expect(networks[0].totalInput).toBe(50);
    expect(networks[0].deficit).toBe(0);
    expect(networks[0].hasDeficit).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// computePowerSummary
// ---------------------------------------------------------------------------

describe("computePowerSummary", () => {
  it("returns zero-totals summary when no power nodes exist", () => {
    const world = makeWorld([]);
    const summary = computePowerSummary(world);
    expect(summary.networks).toHaveLength(0);
    expect(summary.totalOutput).toBe(0);
    expect(summary.totalInput).toBe(0);
    expect(summary.deficit).toBe(0);
    expect(summary.networksInDeficit).toBe(0);
    expect(summary.networksInDeficitUnderDrought).toBe(0);
  });

  it("aggregates totals across multiple networks", () => {
    // Network A: 50hp out, 40hp in (no deficit)
    // Network B: 30hp out, 60hp in (deficit=30)
    const world = makeWorld([
      makePowerEntity("gen-a", "PowerWheel", 0, 50, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("con-a", "LumberMill", 40, 0, { X: 1, Y: 0, Z: 0 }),
      makePowerEntity("gen-b", "PowerWheel", 0, 30, { X: 20, Y: 0, Z: 0 }),
      makePowerEntity("con-b", "LumberMill", 60, 0, { X: 21, Y: 0, Z: 0 }),
    ]);
    const summary = computePowerSummary(world);
    expect(summary.networks).toHaveLength(2);
    expect(summary.totalOutput).toBe(80);   // 50 + 30
    expect(summary.totalInput).toBe(100);   // 40 + 60
    expect(summary.deficit).toBe(20);       // 100 - 80
    expect(summary.networksInDeficit).toBe(1);
  });

  it("counts networksInDeficitUnderDrought correctly", () => {
    // A water wheel with no constant backup — any drought creates deficit
    const world = makeWorld([
      makePowerEntity("ww-1", "WaterWheel", 0, 50, { X: 0, Y: 0, Z: 0 }),
      makePowerEntity("lm-1", "LumberMill", 40, 0, { X: 1, Y: 0, Z: 0 }),
    ]);
    const summary = computePowerSummary(world);
    // Under drought WaterWheel drops to 0 → deficit 40-0=40
    expect(summary.networksInDeficitUnderDrought).toBe(1);
  });
});
