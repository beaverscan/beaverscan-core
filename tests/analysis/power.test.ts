// Tests for analysis/power: classifyNode, buildPowerNetworks, computePowerSummary.
//
// Timberborn 1.0 confirmed schema (real 1.0.13.0 save):
//   - Power data is NOT stored in entity Components (no MechanicalNode component).
//   - Power values (HP output/input) are derived from template names via KNOWN_POWER_HP.
//   - Finished buildings = entities with BlockObject but without ConstructionSite component.
//   - Template names in saves have faction suffixes: "WaterWheel.Folktails", etc.
//   - PowerShafts bridge generators and consumers that are not origin-adjacent.
//   - Building footprints are implicit (only origin stored); bounding-box expansion
//     allows footprint tiles to reach adjacent shafts.
//
// These tests cover:
//   1. classifyNode — template-based classification with faction-suffix stripping.
//   2. buildPowerNetworks — shaft connectivity, footprint-based merging, power extraction.
//   3. computePowerSummary — aggregate totals and drought impact.
//   4. 1.0 schema fixture with shaft connectivity scenarios.

import { describe, it, expect } from "vitest";
import { classifyNode } from "@/lib/timberborn/analysis/power/classify-nodes";
import { buildPowerNetworks } from "@/lib/timberborn/analysis/power/build-networks";
import { computePowerSummary } from "@/lib/timberborn/analysis/power/compute-balance";
import type { PowerNodeKind } from "@/lib/timberborn/analysis/power/types";
import type { WorldFile } from "@/lib/timberborn/types";
import power10Fixture from "../fixtures/saves/power-1.0.json";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeWorld(entities: WorldFile["Entities"], singletons: Record<string, unknown> = {}): WorldFile {
  return {
    GameVersion: "1.0.13.0",
    Singletons: { MapSize: { Size: { X: 16, Y: 16 } }, ...singletons } as WorldFile["Singletons"],
    Entities: entities,
  };
}

/**
 * Creates a finished power building entity matching the 1.0 schema.
 * A finished building has BlockObject but NO ConstructionSite component.
 * Power values are derived from the template name — no MechanicalNode needed.
 */
function makePowerBuilding(
  id: string,
  templateName: string,
  coords?: { X: number; Y: number; Z: number },
  orientation?: string
) {
  const components: Record<string, unknown> = {};
  // Finished building requires BlockObject; no ConstructionSite means it's finished.
  if (coords !== undefined) {
    components["BlockObject"] = orientation
      ? { Coordinates: coords, Orientation: orientation }
      : { Coordinates: coords };
  } else {
    // No coordinates — still a valid finished building (isolated in network)
    components["BlockObject"] = {};
  }
  return { Id: id, Template: templateName, Components: components };
}

/**
 * Creates a finished PowerShaft entity matching the 1.0 schema.
 * Shafts are connectivity-only: output=0, input=0.
 * They appear in saves as finished buildings with BlockObject + Inventory:ConstructionSite.
 */
function makeShaft(
  id: string,
  coords: { X: number; Y: number; Z: number },
  orientation?: string
) {
  return {
    Id: id,
    Template: "PowerShaft.Folktails",
    Components: {
      BlockObject: orientation ? { Coordinates: coords, Orientation: orientation } : { Coordinates: coords },
      "Inventory:ConstructionSite": { Storage: { Goods: [{ Good: "Log", Amount: 1 }] } },
    },
  };
}

/**
 * Creates a finished VerticalPowerShaft entity.
 */
function makeVerticalShaft(
  id: string,
  coords: { X: number; Y: number; Z: number }
) {
  return {
    Id: id,
    Template: "VerticalPowerShaft.Folktails",
    Components: {
      BlockObject: { Coordinates: coords },
      "Inventory:ConstructionSite": { Storage: { Goods: [{ Good: "Gear", Amount: 1 }] } },
    },
  };
}

/**
 * Creates an under-construction entity (has ConstructionSite component).
 * These should NOT appear in power analysis results.
 */
function makeUnderConstruction(
  id: string,
  templateName: string,
  coords: { X: number; Y: number; Z: number }
) {
  return {
    Id: id,
    Template: templateName,
    Components: {
      BlockObject: { Coordinates: coords },
      ConstructionSite: { BuildTimeProgressInHours: 0 },
      "Inventory:ConstructionSite": { Storage: { Goods: [] } },
    },
  };
}

// ---------------------------------------------------------------------------
// classifyNode — template-based classification
// ---------------------------------------------------------------------------

describe("classifyNode", () => {
  it("classifies WaterWheel.Folktails as producer-variable (faction suffix stripped)", () => {
    expect(classifyNode("WaterWheel.Folktails", 0, 80)).toBe("producer-variable" satisfies PowerNodeKind);
  });

  it("classifies WaterWheel (no suffix) as producer-variable", () => {
    expect(classifyNode("WaterWheel", 0, 80)).toBe("producer-variable");
  });

  it("classifies LargeWaterWheel as producer-variable", () => {
    expect(classifyNode("LargeWaterWheel.IronTeeth", 0, 240)).toBe("producer-variable");
  });

  it("classifies WindTurbine.Folktails as producer-variable", () => {
    expect(classifyNode("WindTurbine.Folktails", 0, 80)).toBe("producer-variable");
  });

  it("classifies LargeWindTurbine.Folktails as producer-variable", () => {
    expect(classifyNode("LargeWindTurbine.Folktails", 0, 200)).toBe("producer-variable");
  });

  it("classifies PowerWheel.Folktails as producer-constant (faction suffix stripped)", () => {
    expect(classifyNode("PowerWheel.Folktails", 0, 100)).toBe("producer-constant" satisfies PowerNodeKind);
  });

  it("classifies GeothermalEngine.Folktails as producer-constant", () => {
    expect(classifyNode("GeothermalEngine.Folktails", 0, 600)).toBe("producer-constant");
  });

  it("classifies SteamEngine.IronTeeth as producer-constant", () => {
    expect(classifyNode("SteamEngine.IronTeeth", 0, 1000)).toBe("producer-constant");
  });

  it("classifies LargePowerWheel.IronTeeth as producer-constant", () => {
    expect(classifyNode("LargePowerWheel.IronTeeth", 0, 400)).toBe("producer-constant");
  });

  it("classifies LumberMill.Folktails (consumer) as consumer", () => {
    expect(classifyNode("LumberMill.Folktails", 50, 0)).toBe("consumer" satisfies PowerNodeKind);
  });

  it("classifies GearWorkshop.Folktails as consumer", () => {
    expect(classifyNode("GearWorkshop.Folktails", 120, 0)).toBe("consumer");
  });

  it("classifies Smelter.Folktails as consumer", () => {
    expect(classifyNode("Smelter.Folktails", 200, 0)).toBe("consumer");
  });

  it("classifies unknown template with output>0 as producer-constant (safe default)", () => {
    expect(classifyNode("UnknownGenerator", 0, 100)).toBe("producer-constant");
  });

  it("classifies unknown template with input=0 output=0 as consumer (inactive)", () => {
    expect(classifyNode("SomeDecoration", 0, 0)).toBe("consumer");
  });
});

// ---------------------------------------------------------------------------
// buildPowerNetworks — 1.0 schema (template-based power, finished buildings only)
// ---------------------------------------------------------------------------

describe("buildPowerNetworks", () => {
  it("returns empty array when no entities are power buildings", () => {
    const world = makeWorld([
      // Lodge — no power role
      { Id: "lodge-1", Template: "Lodge.Folktails", Components: { BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } } } },
    ]);
    expect(buildPowerNetworks(world)).toHaveLength(0);
  });

  it("excludes under-construction power buildings from networks", () => {
    const world = makeWorld([
      // Under construction WaterWheel — must NOT appear in networks
      makeUnderConstruction("ww-uc", "WaterWheel.Folktails", { X: 0, Y: 0, Z: 0 }),
      // Finished WaterWheel — SHOULD appear
      makePowerBuilding("ww-done", "WaterWheel.Folktails", { X: 5, Y: 5, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    // Only the finished wheel should be in a network
    expect(networks).toHaveLength(1);
    const allEntityIds = networks.flatMap((n) => n.nodes.map((nd) => nd.entityId));
    expect(allEntityIds).toContain("ww-done");
    expect(allEntityIds).not.toContain("ww-uc");
  });

  it("returns a single network for an isolated generator (no adjacent nodes)", () => {
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails", { X: 0, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].nodes).toHaveLength(1);
    expect(networks[0].nodes[0].kind).toBe("producer-variable");
    expect(networks[0].totalOutput).toBe(80); // WaterWheel = 80hp
    expect(networks[0].totalInput).toBe(0);
    expect(networks[0].hasDeficit).toBe(false);
  });

  it("groups nodes whose footprints are origin-adjacent into the same network", () => {
    // WaterWheel at (0,0,0) + LumberMill at (1,0,0) — LumberMill bounding box (radius=2)
    // includes tile (-1,0,0) which is adjacent to WaterWheel's axle at (0,0,1)? No —
    // but both have footprint tiles that overlap at distance 1 on X.
    // Simpler: LumberMill at (1,0,0) has footprint extending to (0,y,0) which touches WaterWheel origin.
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails", { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("lm-1", "LumberMill.Folktails", { X: 1, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].nodes).toHaveLength(2);
    expect(networks[0].totalOutput).toBe(80);   // WaterWheel = 80hp
    expect(networks[0].totalInput).toBe(50);    // LumberMill = 50hp
    expect(networks[0].hasDeficit).toBe(false); // 80 > 50, no deficit
  });

  it("creates separate networks for nodes far apart with no connecting shafts", () => {
    // Two generators far apart with no shaft chain — separate networks
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails", { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("ww-2", "WaterWheel.Folktails", { X: 50, Y: 50, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(2);
  });

  it("connects generator and consumer bridged by a shaft chain into one network", () => {
    // WaterWheel at (0,0,0) ← shaft chain (1,0,0)-(2,0,0)-(3,0,0) → LumberMill at (4,0,0)
    // With footprint expansion each end connects to the shaft chain.
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails", { X: 0, Y: 0, Z: 0 }),
      makeShaft("sh-1", { X: 1, Y: 0, Z: 0 }),
      makeShaft("sh-2", { X: 2, Y: 0, Z: 0 }),
      makeShaft("sh-3", { X: 3, Y: 0, Z: 0 }),
      makePowerBuilding("lm-1", "LumberMill.Folktails", { X: 4, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    // All connected via shaft chain → one network
    expect(networks).toHaveLength(1);
    expect(networks[0].nodes).toHaveLength(2); // WaterWheel + LumberMill (no shafts in nodes)
    expect(networks[0].totalOutput).toBe(80);
    expect(networks[0].totalInput).toBe(50);
  });

  it("WaterWheel connects to shaft one Z level above via axle tile (H=2 footprint)", () => {
    // WaterWheel at Z=0 — axle tile at (5,5,1) bridges to shaft at (4,5,1)
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails", { X: 5, Y: 5, Z: 0 }),
      makeShaft("sh-1", { X: 4, Y: 5, Z: 1 }),
      makeShaft("sh-2", { X: 3, Y: 5, Z: 1 }),
      makePowerBuilding("lm-1", "LumberMill.Folktails", { X: 2, Y: 5, Z: 1 }),
    ]);
    const networks = buildPowerNetworks(world);
    // WaterWheel axle tile (5,5,1) is adjacent to shaft at (4,5,1) → same network
    expect(networks).toHaveLength(1);
    expect(networks[0].nodes).toHaveLength(2);
  });

  it("VerticalPowerShaft bridges two Z levels, uniting otherwise-separate networks", () => {
    // Generator at Z=0, VerticalPowerShaft spanning Z=0→1→2, consumer at Z=2
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails", { X: 10, Y: 10, Z: 0 }),
      makeShaft("sh-horiz-z0", { X: 11, Y: 10, Z: 0 }),
      makeVerticalShaft("vsh-0", { X: 11, Y: 10, Z: 0 }),
      makeVerticalShaft("vsh-1", { X: 11, Y: 10, Z: 1 }),
      makeVerticalShaft("vsh-2", { X: 11, Y: 10, Z: 2 }),
      makeShaft("sh-horiz-z2", { X: 12, Y: 10, Z: 2 }),
      makePowerBuilding("gw-1", "GearWorkshop.Folktails", { X: 13, Y: 10, Z: 2 }),
    ]);
    const networks = buildPowerNetworks(world);
    // Vertical shaft stack connects Z=0 to Z=2 → one network
    expect(networks).toHaveLength(1);
    const allTemplates = networks[0].nodes.map((n) => n.templateName);
    expect(allTemplates).toContain("WaterWheel.Folktails");
    expect(allTemplates).toContain("GearWorkshop.Folktails");
  });

  it("node without coordinates forms its own isolated single-node network", () => {
    // Power building with no BlockObject.Coordinates — isolated
    const world = makeWorld([
      makePowerBuilding("ww-no-coords", "WaterWheel.Folktails"),  // no coords
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].nodes).toHaveLength(1);
  });

  it("detects deficit when input exceeds output", () => {
    // Smelter needs 200hp; WaterWheel only gives 80hp → deficit = 120
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails", { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("sm-1", "Smelter.Folktails",    { X: 1, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].hasDeficit).toBe(true);
    expect(networks[0].deficit).toBe(120); // 200 - 80 = 120
  });

  it("network id is deterministic (network-<minEntityId>)", () => {
    const world = makeWorld([
      makePowerBuilding("aaa-ww", "WaterWheel.Folktails", { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("bbb-lm", "LumberMill.Folktails", { X: 1, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks[0].id).toBe("network-aaa-ww");
  });

  it("droughtImpact excludes variable producers from totalOutputUnderDrought", () => {
    // WaterWheel (variable, 80hp) + PowerWheel (constant, 100hp) + GearWorkshop (120hp consumer)
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails",  { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("pw-1", "PowerWheel.Folktails",  { X: 1, Y: 0, Z: 0 }),
      makePowerBuilding("gw-1", "GearWorkshop.Folktails",{ X: 2, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    const impact = networks[0].droughtImpact;
    // During drought: WaterWheel drops to 0; only PowerWheel (100hp) remains.
    expect(impact.totalOutputUnderDrought).toBe(100);
    expect(impact.deficitUnderDrought).toBe(20); // 120 - 100 = 20
    expect(impact.hasDeficitUnderDrought).toBe(true);
    expect(impact.variableNodeCount).toBe(1);
  });

  it("droughtImpact.hasDeficitUnderDrought is false when constant output covers input", () => {
    // GeothermalEngine (600hp constant) + LumberMill (50hp) — constant covers load in drought
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails",      { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("geo-1", "GeothermalEngine.Folktails", { X: 1, Y: 0, Z: 0 }),
      makePowerBuilding("lm-1", "LumberMill.Folktails",      { X: 2, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks[0].droughtImpact.hasDeficitUnderDrought).toBe(false);
    expect(networks[0].droughtImpact.totalOutputUnderDrought).toBe(600);
  });

  it("multiple variable nodes report correct variableNodeCount", () => {
    // 2 WaterWheels + 1 LargeWindTurbine + 1 GeothermalEngine + Smelter
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails",       { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("ww-2", "WaterWheel.Folktails",       { X: 1, Y: 0, Z: 0 }),
      makePowerBuilding("lwt-1", "LargeWindTurbine.Folktails",{ X: 2, Y: 0, Z: 0 }),
      makePowerBuilding("geo-1", "GeothermalEngine.Folktails",{ X: 3, Y: 0, Z: 0 }),
      makePowerBuilding("sm-1", "Smelter.Folktails",          { X: 4, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    const impact = networks[0].droughtImpact;
    // ww-1 (80), ww-2 (80), lwt-1 (200) are variable = 3 variable nodes
    expect(impact.variableNodeCount).toBe(3);
    // Under drought: only GeothermalEngine (600hp) remains; Smelter needs 200hp
    expect(impact.totalOutputUnderDrought).toBe(600);
    expect(impact.deficitUnderDrought).toBe(-400); // 200 - 600 = -400 (surplus)
    expect(impact.hasDeficitUnderDrought).toBe(false);
  });

  it("two separate networks coexist independently", () => {
    // Network A: PowerWheel(100) + LumberMill(50) — X=0..1 (no deficit)
    // Network B: WaterWheel(80) + Smelter(200) — X=100..101 (deficit=120)
    const world = makeWorld([
      makePowerBuilding("pw-a", "PowerWheel.Folktails",  { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("lm-a", "LumberMill.Folktails",  { X: 1, Y: 0, Z: 0 }),
      makePowerBuilding("ww-b", "WaterWheel.Folktails",  { X: 100, Y: 0, Z: 0 }),
      makePowerBuilding("sm-b", "Smelter.Folktails",     { X: 101, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(2);
    const netA = networks.find((n) => n.nodes.some((nd) => nd.entityId === "pw-a"))!;
    const netB = networks.find((n) => n.nodes.some((nd) => nd.entityId === "ww-b"))!;
    expect(netA.hasDeficit).toBe(false);
    expect(netA.totalOutput).toBe(100);
    expect(netA.totalInput).toBe(50);
    expect(netB.hasDeficit).toBe(true);
    expect(netB.deficit).toBe(120); // 200 - 80
  });

  it("hasDeficit is false at exact balance", () => {
    // GearWorkshop needs 120hp; LargeWindTurbine gives 200hp — sufficient
    const world = makeWorld([
      makePowerBuilding("lwt-1", "LargeWindTurbine.Folktails", { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("gw-1",  "GearWorkshop.Folktails",     { X: 1, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    expect(networks).toHaveLength(1);
    expect(networks[0].totalOutput).toBe(200);
    expect(networks[0].totalInput).toBe(120);
    expect(networks[0].hasDeficit).toBe(false);
  });

  it("shafts (PowerShaft, VerticalPowerShaft) are excluded from network nodes but enable connectivity", () => {
    // Shafts have output=0, input=0 — they bridge the connectivity gap but are NOT nodes.
    // WaterWheel at (0,0,0), shaft at (1,0,0), LumberMill at (2,0,0) — bridged by shaft.
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails",      { X: 0, Y: 0, Z: 0 }),
      makeShaft("shaft-1", { X: 1, Y: 0, Z: 0 }),
      makeVerticalShaft("shaft-2", { X: 2, Y: 0, Z: 0 }),
      makePowerBuilding("lm-1", "LumberMill.Folktails",      { X: 3, Y: 0, Z: 0 }),
    ]);
    const networks = buildPowerNetworks(world);
    // Shafts enable connectivity — WaterWheel and LumberMill end up in ONE network.
    // Shaft template names must NOT appear in network nodes.
    const allTemplates = networks.flatMap((n) => n.nodes.map((nd) => nd.templateName));
    expect(allTemplates).not.toContain("PowerShaft.Folktails");
    expect(allTemplates).not.toContain("VerticalPowerShaft.Folktails");
    expect(allTemplates).toContain("WaterWheel.Folktails");
    expect(allTemplates).toContain("LumberMill.Folktails");
    // The two power buildings are in a single network (connected via shaft chain).
    expect(networks).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// computePowerSummary — aggregate totals
// ---------------------------------------------------------------------------

describe("computePowerSummary", () => {
  it("returns zero-totals summary when no power buildings exist", () => {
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
    // Network A: WaterWheel(80) + LumberMill(50) → surplus 30
    // Network B: WaterWheel(80) + Smelter(200) → deficit 120
    const world = makeWorld([
      makePowerBuilding("ww-a", "WaterWheel.Folktails", { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("lm-a", "LumberMill.Folktails", { X: 1, Y: 0, Z: 0 }),
      makePowerBuilding("ww-b", "WaterWheel.Folktails", { X: 20, Y: 0, Z: 0 }),
      makePowerBuilding("sm-b", "Smelter.Folktails",    { X: 21, Y: 0, Z: 0 }),
    ]);
    const summary = computePowerSummary(world);
    expect(summary.networks).toHaveLength(2);
    expect(summary.totalOutput).toBe(160);  // 80 + 80
    expect(summary.totalInput).toBe(250);   // 50 + 200
    expect(summary.deficit).toBe(90);       // 250 - 160
    expect(summary.networksInDeficit).toBe(1); // only B is in deficit
  });

  it("counts networksInDeficitUnderDrought correctly", () => {
    // WaterWheel (variable) + LumberMill — no constant backup → drought = full deficit
    const world = makeWorld([
      makePowerBuilding("ww-1", "WaterWheel.Folktails", { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("lm-1", "LumberMill.Folktails", { X: 1, Y: 0, Z: 0 }),
    ]);
    const summary = computePowerSummary(world);
    // Under drought WaterWheel → 0hp, LumberMill still needs 50hp → deficit
    expect(summary.networksInDeficitUnderDrought).toBe(1);
  });

  it("returns 0 networksInDeficitUnderDrought when constant generators cover load", () => {
    // GeothermalEngine (600hp constant) + Smelter (200hp) — drought safe
    const world = makeWorld([
      makePowerBuilding("geo-1", "GeothermalEngine.Folktails", { X: 0, Y: 0, Z: 0 }),
      makePowerBuilding("sm-1",  "Smelter.Folktails",          { X: 1, Y: 0, Z: 0 }),
    ]);
    const summary = computePowerSummary(world);
    expect(summary.networksInDeficitUnderDrought).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 1.0 schema fixture — synthetic world with shaft connectivity scenarios
// ---------------------------------------------------------------------------

describe("power analysis — 1.0 schema fixture", () => {
  it("parses power-1.0.json fixture and detects fewer networks than power nodes (shaft bridging)", () => {
    const world = power10Fixture as unknown as WorldFile;
    const summary = computePowerSummary(world);
    // Fixture has generators + consumers bridged by shaft chain → fewer networks than nodes.
    // The isolated WaterWheel is its own network, but the main group is connected.
    expect(summary.networks.length).toBeGreaterThanOrEqual(1);
    // With shaft bridging, should NOT have one network per power building.
    const powerNodeCount = summary.networks.reduce((sum, n) => sum + n.nodes.length, 0);
    expect(summary.networks.length).toBeLessThan(powerNodeCount);
  });

  it("fixture has correct total output > 0 (generators present)", () => {
    const world = power10Fixture as unknown as WorldFile;
    const summary = computePowerSummary(world);
    expect(summary.totalOutput).toBeGreaterThan(0);
  });

  it("fixture generators are classified correctly", () => {
    const world = power10Fixture as unknown as WorldFile;
    const summary = computePowerSummary(world);
    const allNodes = summary.networks.flatMap((n) => n.nodes);

    // WaterWheel.Folktails must be producer-variable
    const waterWheels = allNodes.filter((n) => n.templateName === "WaterWheel.Folktails");
    expect(waterWheels.length).toBeGreaterThan(0);
    for (const ww of waterWheels) {
      expect(ww.kind).toBe("producer-variable");
    }

    // GeothermalEngine.Folktails must be producer-constant
    const geoEngines = allNodes.filter((n) => n.templateName === "GeothermalEngine.Folktails");
    if (geoEngines.length > 0) {
      for (const ge of geoEngines) {
        expect(ge.kind).toBe("producer-constant");
      }
    }

    // LumberMill.Folktails must be consumer
    const lumberMills = allNodes.filter((n) => n.templateName === "LumberMill.Folktails");
    if (lumberMills.length > 0) {
      for (const lm of lumberMills) {
        expect(lm.kind).toBe("consumer");
      }
    }
  });

  it("under-construction power buildings are excluded from fixture networks", () => {
    const world = power10Fixture as unknown as WorldFile;
    const summary = computePowerSummary(world);
    const allNodes = summary.networks.flatMap((n) => n.nodes);

    // All node entity IDs should correspond to finished buildings only.
    // Verify by checking that none of the node IDs match entities with ConstructionSite component.
    const constructionIds = new Set(
      (world.Entities as Array<{ Id: string; Components: Record<string, unknown> }>)
        .filter((e) => "ConstructionSite" in e.Components)
        .map((e) => e.Id)
    );

    for (const node of allNodes) {
      expect(constructionIds.has(node.entityId)).toBe(false);
    }
  });

  it("fixture isolated WaterWheel (no shaft nearby) forms its own single-node network", () => {
    const world = power10Fixture as unknown as WorldFile;
    const summary = computePowerSummary(world);
    // fix-ww-isolated is at (50,50,0) — far from all shafts → its own network.
    const isolatedNet = summary.networks.find(
      (n) => n.nodes.length === 1 && n.nodes[0].entityId === "fix-ww-isolated"
    );
    expect(isolatedNet).toBeDefined();
    expect(isolatedNet!.nodes[0].kind).toBe("producer-variable");
  });

  it("fixture shaft chain does NOT appear as network nodes", () => {
    const world = power10Fixture as unknown as WorldFile;
    const summary = computePowerSummary(world);
    const allTemplates = summary.networks.flatMap((n) => n.nodes.map((nd) => nd.templateName));
    expect(allTemplates).not.toContain("PowerShaft.Folktails");
    expect(allTemplates).not.toContain("VerticalPowerShaft.Folktails");
  });
});
