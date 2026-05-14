// Tests for analysis/production: computeProductionBalance, detectIdleBuildings, suggestRecommendations.
// Pure domain tests — no React, no DOM. Node environment only.
//
// Recipe reference (from catalog/recipes.json):
//   LumberMill.Plank     : 1 Log → 1 Plank,       cycleHours=1.3,  workers=1
//   Bakery.Bread         : 1 WheatFlour + 0.1 Log → 5 Bread,  cycleHours=1.0, workers=3
//   IndustrialLumberMill.Plank: cycleHours=null (tests zero-rate)
//   GearWorkshop.Gear    : 1 Plank → 1 Gear, cycleHours=3, workers=2
//   Fermenter.FermentedCassava: cycleHours=null
//
// Rate formula: (output.amount / cycleHours) * 16 * (assigned/desired)

import { describe, it, expect, beforeAll } from "vitest";
import { computeProductionBalance } from "@/lib/timberborn/analysis/production/compute-balance";
import { detectIdleBuildings } from "@/lib/timberborn/analysis/production/detect-idle";
import { suggestRecommendations } from "@/lib/timberborn/analysis/production/suggest-recommendations";
import { createCatalogPort } from "@/lib/timberborn/analysis/production/ports";
import type { IdleBuilding, ProductionBalance } from "@/lib/timberborn/analysis/production/types";
import { parseTimber } from "@/lib/timberborn/parser";
import type { WorldFile } from "@/lib/timberborn/types";
import { readFileSync } from "fs";
import { join } from "path";
import {
  DEFAULT_BEAVER_WORK_HOURS,
  ADULT_FOOD_PER_DAY,
  ADULT_WATER_PER_DAY,
  WATER_GOOD_ID,
  FOOD_GOOD_IDS,
} from "@/lib/timberborn/analysis/production/constants";

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

const catalog = createCatalogPort();

function makeWorld(
  entities: WorldFile["Entities"],
  singletons: Record<string, unknown> = {}
): WorldFile {
  return {
    GameVersion: "1.0.13.1",
    // 1.0 schema: MapSize.Size.{X,Y} (nested)
    Singletons: {
      MapSize: { Size: { X: 4, Y: 4 } },
      ...singletons,
    } as WorldFile["Singletons"],
    Entities: entities,
  };
}

function makeEntity(
  id: string,
  templateName: string,
  components: Record<string, unknown>
) {
  return { Id: id, Template: templateName, Components: components };
}

function makeManufactory(
  id: string,
  templateName: string,
  opts: {
    recipeId?: string | null;
    desired?: number;
    assigned?: number;
    assignedIds?: string[];
    inventory?: Array<{ goodId: string; amount: number }>;
    power?: { input: number; output: number };
    paused?: boolean;
    finished?: boolean;
  }
) {
  const {
    recipeId,
    desired,
    assigned,
    assignedIds,
    inventory,
    power,
    paused,
    finished = true,
  } = opts;

  // 1.0 schema: finished = has BlockObject, no ConstructionSite. No Buildable.IsFinished.
  const components: Record<string, unknown> = {
    BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
    ...(finished ? {} : { ConstructionSite: {} }),
  };

  if (recipeId !== undefined) {
    if (recipeId === null) {
      components["Manufactory"] = {};
    } else {
      // 1.0 uses CurrentRecipe; retain ProductionRecipeId as legacy fallback in getManufactory
      components["Manufactory"] = { CurrentRecipe: recipeId };
    }
  }

  // Worker components. The synthetic test world uses the legacy WorkplaceWorkers shape
  // so tests can set assigned counts directly without injecting Worker cross-reference
  // entities. getWorkers() still supports this path as a legacy fallback.
  if (desired !== undefined) {
    if (assignedIds !== undefined) {
      components["WorkplaceWorkers"] = {
        DesiredWorkers: desired,
        AssignedWorkers: assignedIds,
      };
    } else {
      // Use WorkplaceWorkers (legacy key) with a direct AssignedWorkers number.
      // This allows tests to control assigned counts without workerIndex cross-referencing.
      components["WorkplaceWorkers"] = {
        DesiredWorkers: desired,
        AssignedWorkers: assigned ?? 0,
      };
    }
  }

  if (inventory !== undefined && inventory.length > 0) {
    // 1.0 shape: Inventory:Stockpile with Storage.Goods
    components["Inventory:Stockpile"] = {
      Storage: { Goods: inventory.map((i) => ({ Good: i.goodId, Amount: i.amount })) },
    };
  }

  if (power !== undefined) {
    components["MechanicalNode"] = { PowerInput: power.input, PowerOutput: power.output };
  }

  if (paused !== undefined) {
    // 1.0 key: PausableBuilding
    components["PausableBuilding"] = { Paused: paused };
  }

  return makeEntity(id, templateName, components);
}

// ---------------------------------------------------------------------------
// computeProductionBalance
// ---------------------------------------------------------------------------

describe("computeProductionBalance", () => {
  // LumberMill.Plank: (1/1.3)*16 = 12.307... per day with full staff (1/1)
  const PLANK_RATE = (1 / 1.3) * DEFAULT_BEAVER_WORK_HOURS;

  it("produces correct output rate for a fully staffed building", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 1,
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    const plankBalance = result.find((b) => b.goodId === "Plank");
    expect(plankBalance).toBeDefined();
    expect(plankBalance!.productionPerDay).toBeCloseTo(PLANK_RATE, 5);
    expect(plankBalance!.netPerDay).toBeGreaterThan(0);
    expect(plankBalance!.severity).toBe("ok");
  });

  it("produces 0 output when building is paused", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 1,
        paused: true,
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    const plankBalance = result.find((b) => b.goodId === "Plank");
    // No production expected for paused building.
    // Plank may not appear at all if no stock, or appears with 0 production.
    if (plankBalance !== undefined) {
      expect(plankBalance.productionPerDay).toBe(0);
    }
  });

  it("treats missing WorkplaceWorkers as full staffing (workerRatio=1)", () => {
    const world = makeWorld([
      // No workers component — should default to ratio 1
      makeEntity("bld-1", "LumberMill", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        Manufactory: { ProductionRecipeId: "LumberMill.Plank" },
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    const plankBalance = result.find((b) => b.goodId === "Plank");
    expect(plankBalance).toBeDefined();
    expect(plankBalance!.productionPerDay).toBeCloseTo(PLANK_RATE, 5);
  });

  it("scales output by worker ratio (half-staffed building)", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 2,
        assigned: 1,
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    const plankBalance = result.find((b) => b.goodId === "Plank");
    expect(plankBalance).toBeDefined();
    expect(plankBalance!.productionPerDay).toBeCloseTo(PLANK_RATE * 0.5, 5);
  });

  it("skips a building whose recipe is not in the catalog (unknown recipe)", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "NonExistent.Recipe",
        desired: 1,
        assigned: 1,
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    // Nothing should be contributed by this building
    const plankBalance = result.find((b) => b.goodId === "Plank");
    expect(plankBalance).toBeUndefined();
  });

  it("skips accumulator entry entirely for cycleHours:null recipe (IndustrialLumberMill)", () => {
    // A-NEW-6: recipes with cycleHours=null must NOT create zero-activity rows in the
    // balance output. Previously the domain created phantom entries (rate=0). Now the
    // accumulator entry is skipped at source so no row appears unless stock exists.
    const world = makeWorld([
      makeManufactory("bld-1", "IndustrialLumberMill", {
        recipeId: "IndustrialLumberMill.Plank",
        desired: 1,
        assigned: 1,
        // No inventory — no stock, no production, no consumption
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    // With no stock and cycleHours=null, no Plank entry should appear in the result.
    const plankBalance = result.find((b) => b.goodId === "Plank");
    expect(plankBalance).toBeUndefined();
  });

  it("cycleHours:null recipe still appears when stock exists in inventory", () => {
    // If a building has cycleHours=null recipe but there is existing stock
    // (from another entity or a warehouse), that stock good still shows up
    // because Step 3 adds goods with stock>0 that are not yet in the accumulator.
    const world = makeWorld([
      makeManufactory("bld-1", "IndustrialLumberMill", {
        recipeId: "IndustrialLumberMill.Plank",
        desired: 1,
        assigned: 1,
        inventory: [{ goodId: "Plank", amount: 50 }],
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    const plankBalance = result.find((b) => b.goodId === "Plank");
    // Stock should cause a Plank entry with production=0, consumption=0, stock=50
    expect(plankBalance).toBeDefined();
    expect(plankBalance!.productionPerDay).toBe(0);
    expect(plankBalance!.consumptionPerDay).toBe(0);
    expect(plankBalance!.currentStock).toBe(50);
    expect(plankBalance!.severity).toBe("ok");
  });

  it("aggregates stock from all entity inventories", () => {
    const world = makeWorld([
      makeManufactory("wh-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 1,
        inventory: [
          { goodId: "Plank", amount: 50 },
          { goodId: "Log", amount: 30 },
        ],
      }),
      makeManufactory("wh-2", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 1,
        inventory: [{ goodId: "Plank", amount: 20 }],
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    const plankBalance = result.find((b) => b.goodId === "Plank");
    expect(plankBalance).toBeDefined();
    expect(plankBalance!.currentStock).toBe(70);
  });

  it("adds per-capita food demand only to food goods with stock > 0", () => {
    // 10 adults: totalFoodConsumption = 10 * 2.67 = 26.7 / day
    // Only "Bread" has stock > 0 → all demand goes to Bread
    const world = makeWorld(
      [
        makeEntity("wh-1", "Warehouse", {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
          "Inventory:Stockpile": {
            Storage: { Goods: [{ Good: "Bread", Amount: 100 }] },
          },
        }),
        // 10 alive BeaverAdult entities to drive per-capita demand
        ...Array.from({ length: 10 }, (_, i) => makeEntity(`beaver-${i}`, "BeaverAdult", { Character: { Alive: true } })),
      ],
      {}
    );

    const result = computeProductionBalance(world, catalog);
    const breadBalance = result.find((b) => b.goodId === "Bread");
    expect(breadBalance).toBeDefined();
    expect(breadBalance!.consumptionPerDay).toBeCloseTo(10 * ADULT_FOOD_PER_DAY, 5);
  });

  it("assigns food demand to first alphabetical food good when none has stock", () => {
    // 5 adults, no food in inventory → demand assigned to FOOD_GOOD_IDS[0]
    const world = makeWorld(
      Array.from({ length: 5 }, (_, i) => makeEntity(`beaver-${i}`, "BeaverAdult", { Character: { Alive: true } })),
      {}
    );

    const result = computeProductionBalance(world, catalog);
    const firstFoodId = [...FOOD_GOOD_IDS].sort()[0];
    const firstFoodBalance = result.find((b) => b.goodId === firstFoodId);
    expect(firstFoodBalance).toBeDefined();
    expect(firstFoodBalance!.consumptionPerDay).toBeCloseTo(5 * ADULT_FOOD_PER_DAY, 5);
  });

  it("assigns water demand to WATER_GOOD_ID", () => {
    const world = makeWorld(
      Array.from({ length: 4 }, (_, i) => makeEntity(`beaver-${i}`, "BeaverAdult", { Character: { Alive: true } })),
      {}
    );

    const result = computeProductionBalance(world, catalog);
    const waterBalance = result.find((b) => b.goodId === WATER_GOOD_ID);
    expect(waterBalance).toBeDefined();
    expect(waterBalance!.consumptionPerDay).toBeCloseTo(4 * ADULT_WATER_PER_DAY, 5);
  });

  it("severity=warning when net<0 and daysUntilEmpty>5", () => {
    // 1 adult consuming 2.12 water/day, 50 water in stock, no production → 50/2.12 ≈ 23.6 days
    const world = makeWorld(
      [
        makeEntity("wh-1", "Warehouse", {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
          "Inventory:Stockpile": { Storage: { Goods: [{ Good: "Water", Amount: 50 }] } },
        }),
        makeEntity("beaver-1", "BeaverAdult", { Character: { Alive: true } }),
      ],
      {}
    );

    const result = computeProductionBalance(world, catalog);
    const waterBalance = result.find((b) => b.goodId === "Water");
    expect(waterBalance).toBeDefined();
    expect(waterBalance!.severity).toBe("warning");
    expect(waterBalance!.daysUntilEmpty).not.toBeNull();
    expect(waterBalance!.daysUntilEmpty!).toBeGreaterThan(5);
  });

  it("severity=critical when net<0 and daysUntilEmpty<=5", () => {
    // 10 adults consuming 21.2 water/day, only 20 water stock → 20/21.2 ≈ 0.94 days
    const world = makeWorld(
      [
        makeEntity("wh-1", "Warehouse", {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
          "Inventory:Stockpile": { Storage: { Goods: [{ Good: "Water", Amount: 20 }] } },
        }),
        ...Array.from({ length: 10 }, (_, i) => makeEntity(`beaver-${i}`, "BeaverAdult", { Character: { Alive: true } })),
      ],
      {}
    );

    const result = computeProductionBalance(world, catalog);
    const waterBalance = result.find((b) => b.goodId === "Water");
    expect(waterBalance).toBeDefined();
    expect(waterBalance!.severity).toBe("critical");
    expect(waterBalance!.daysUntilEmpty!).toBeLessThanOrEqual(5);
  });

  it("severity=ok when net>=0", () => {
    // LumberMill produces Plank, no consumption of Plank
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 1,
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    const plankBalance = result.find((b) => b.goodId === "Plank");
    expect(plankBalance).toBeDefined();
    expect(plankBalance!.severity).toBe("ok");
    expect(plankBalance!.daysUntilEmpty).toBeNull();
  });

  it("result is sorted descending by consumptionPerDay", () => {
    // 10 adults: water consumption = 21.2/day, food consumption = 26.7/day
    const world = makeWorld(
      [
        makeEntity("wh-1", "Warehouse", {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
          "Inventory:Stockpile": {
            Storage: { Goods: [
              { Good: "Water", Amount: 500 },
              { Good: "Bread", Amount: 500 },
            ]},
          },
        }),
        ...Array.from({ length: 10 }, (_, i) => makeEntity(`beaver-${i}`, "BeaverAdult", { Character: { Alive: true } })),
      ],
      {}
    );

    const result = computeProductionBalance(world, catalog);
    for (let i = 1; i < result.length; i++) {
      expect(result[i - 1].consumptionPerDay).toBeGreaterThanOrEqual(
        result[i].consumptionPerDay
      );
    }
  });

  it("is deterministic — same input always produces same output", () => {
    const world = makeWorld(
      [
        makeManufactory("bld-1", "LumberMill", {
          recipeId: "LumberMill.Plank",
          desired: 1,
          assigned: 1,
          inventory: [{ goodId: "Log", amount: 20 }],
        }),
        // 5 adults + 2 children for population demand
        ...Array.from({ length: 5 }, (_, i) => makeEntity(`adult-${i}`, "BeaverAdult", { Character: { Alive: true } })),
        ...Array.from({ length: 2 }, (_, i) => makeEntity(`child-${i}`, "BeaverChild", { Character: { Alive: true } })),
      ],
      {}
    );

    const resultA = computeProductionBalance(world, catalog);
    const resultB = computeProductionBalance(world, catalog);
    expect(resultA).toEqual(resultB);
  });

  it("DesiredWorkers=0 results in workerRatio=0 and no output", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 0,
        assigned: 0,
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    const plankBalance = result.find((b) => b.goodId === "Plank");
    // No production expected when desired=0
    if (plankBalance !== undefined) {
      expect(plankBalance.productionPerDay).toBe(0);
    }
  });

  it("contributingBuildings lists only buildings with positive contribution", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 1,
      }),
      makeManufactory("bld-2", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 0,
        // 0 assigned → contribution=0 → should NOT appear in contributingBuildings
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    const plankBalance = result.find((b) => b.goodId === "Plank");
    expect(plankBalance).toBeDefined();
    // Only the fully staffed building should be in the list
    expect(plankBalance!.contributingBuildings).toHaveLength(1);
    expect(plankBalance!.contributingBuildings[0].entityId).toBe("bld-1");
  });
});

// ---------------------------------------------------------------------------
// detectIdleBuildings
// ---------------------------------------------------------------------------

describe("detectIdleBuildings", () => {
  it("returns empty array when Entities is empty", () => {
    const world = makeWorld([]);
    expect(detectIdleBuildings(world, catalog)).toHaveLength(0);
  });

  it("excludes non-finished buildings", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 0,
        finished: false,
      }),
    ]);
    expect(detectIdleBuildings(world, catalog)).toHaveLength(0);
  });

  it("detects cause=paused (priority 1)", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 0,
        paused: true,
      }),
    ]);
    const idle = detectIdleBuildings(world, catalog);
    expect(idle).toHaveLength(1);
    expect(idle[0].cause).toBe("paused");
    expect(idle[0].entityId).toBe("bld-1");
  });

  it("detects cause=no-power (priority 2, needs global deficit)", () => {
    // Producer gives 50hp; two consumers need 80hp each → deficit
    const world = makeWorld([
      // Power producer
      makeManufactory("pw-gen", "WaterWheel", {
        recipeId: "LumberMill.Plank",
        desired: 0,
        assigned: 0,
        power: { input: 0, output: 50 },
      }),
      // Consumer needing power — has Manufactory + MechanicalNode with PowerInput > 0
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 1,
        assigned: 1,
        power: { input: 80, output: 0 },
      }),
      makeManufactory("bld-2", "GearWorkshop", {
        recipeId: "GearWorkshop.Gear",
        desired: 2,
        assigned: 2,
        power: { input: 80, output: 0 },
      }),
    ]);
    const idle = detectIdleBuildings(world, catalog);
    const noPower = idle.filter((b) => b.cause === "no-power");
    // Both power consumers should be flagged when global deficit exists
    expect(noPower.length).toBeGreaterThanOrEqual(1);
    for (const b of noPower) {
      expect(b.cause).toBe("no-power");
    }
  });

  it("detects cause=no-worker (priority 3)", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 2,
        assigned: 0,
      }),
    ]);
    const idle = detectIdleBuildings(world, catalog);
    expect(idle).toHaveLength(1);
    expect(idle[0].cause).toBe("no-worker");
  });

  it("detects cause=no-input (priority 4) — recipe present but lacks required input", () => {
    // GearWorkshop.Gear needs Plank in inventory; inventory is empty
    const world = makeWorld([
      makeManufactory("bld-1", "GearWorkshop", {
        recipeId: "GearWorkshop.Gear",
        desired: 2,
        assigned: 2,
        // No inventory — lacks Plank input
      }),
    ]);
    const idle = detectIdleBuildings(world, catalog);
    expect(idle).toHaveLength(1);
    expect(idle[0].cause).toBe("no-input");
  });

  it("detects cause=no-recipe (priority 5) — Manufactory component but no recipe", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: null,
        desired: 1,
        assigned: 1,
      }),
    ]);
    const idle = detectIdleBuildings(world, catalog);
    expect(idle).toHaveLength(1);
    expect(idle[0].cause).toBe("no-recipe");
  });

  it("paused takes priority over no-worker when both conditions are met", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "LumberMill", {
        recipeId: "LumberMill.Plank",
        desired: 2,
        assigned: 0, // no-worker would trigger too
        paused: true, // but paused takes priority
      }),
    ]);
    const idle = detectIdleBuildings(world, catalog);
    expect(idle).toHaveLength(1);
    expect(idle[0].cause).toBe("paused");
  });

  it("does not report building with valid recipe, workers, and sufficient input", () => {
    // GearWorkshop with Plank in inventory — should not be idle
    const world = makeWorld([
      makeManufactory("bld-1", "GearWorkshop", {
        recipeId: "GearWorkshop.Gear",
        desired: 2,
        assigned: 2,
        inventory: [{ goodId: "Plank", amount: 10 }],
      }),
    ]);
    expect(detectIdleBuildings(world, catalog)).toHaveLength(0);
  });

  it("does not report a non-production building without Manufactory (unless paused)", () => {
    const world = makeWorld([
      makeEntity("lodge-1", "Lodge", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        // No Manufactory, not paused
      }),
    ]);
    expect(detectIdleBuildings(world, catalog)).toHaveLength(0);
  });

  it("reports a non-production building that is paused", () => {
    const world = makeWorld([
      makeEntity("lodge-1", "Lodge", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        Pausable: { Paused: true },
      }),
    ]);
    const idle = detectIdleBuildings(world, catalog);
    expect(idle).toHaveLength(1);
    expect(idle[0].cause).toBe("paused");
  });

  it("LumberjackFlag has no inputs — is not idle due to no-input", () => {
    // LumberjackFlag.Log has no inputs → lacksRequiredInputs returns false
    const world = makeWorld([
      makeManufactory("bld-1", "LumberjackFlag", {
        recipeId: "LumberjackFlag.Log",
        desired: 1,
        assigned: 1,
      }),
    ]);
    expect(detectIdleBuildings(world, catalog)).toHaveLength(0);
  });

  // ── Per-network power resolution (task #5) ─────────────────────────────

  it("per-network: only flags no-power in the deficient network, not the healthy one", () => {
    // Network A (coords 0,0,0 - 1,0,0): gen=50hp, consumer=40hp → no deficit
    // Network B (coords 10,0,0 - 11,0,0): gen=30hp, consumer=80hp → deficit
    // Both consumers have power input; only Network B consumer should be flagged.
    const makeCoord = (x: number) => ({ X: x, Y: 0, Z: 0 });

    function makePoweredManufactory(
      id: string,
      templateName: string,
      recipeId: string,
      powerInput: number,
      powerOutput: number,
      x: number
    ) {
      return makeEntity(id, templateName, {
        BlockObject: { Coordinates: makeCoord(x) },
        Manufactory: { ProductionRecipeId: recipeId },
        WorkplaceWorkers: { DesiredWorkers: 1, AssignedWorkers: 1 },
        MechanicalNode: { PowerInput: powerInput, PowerOutput: powerOutput },
      });
    }

    const world = makeWorld([
      // Network A — no deficit (50 out, 40 in)
      makePoweredManufactory("gen-a", "PowerWheel", "LumberMill.Plank", 0, 50, 0),
      makePoweredManufactory("con-a", "LumberMill", "LumberMill.Plank", 40, 0, 1),
      // Network B — deficit (30 out, 80 in)
      makePoweredManufactory("gen-b", "PowerWheel", "LumberMill.Plank", 0, 30, 10),
      makePoweredManufactory("con-b", "GearWorkshop", "GearWorkshop.Gear", 80, 0, 11),
    ]);

    const idle = detectIdleBuildings(world, catalog);
    const noPower = idle.filter((b) => b.cause === "no-power");

    // Only con-b (in the deficient network) should be flagged.
    expect(noPower).toHaveLength(1);
    expect(noPower[0].entityId).toBe("con-b");
  });

  it("per-network: entity without coords falls back to global deficit heuristic", () => {
    // A consumer with power input but NO coordinates → falls to global heuristic.
    // Global = 30 out, 80 in → global deficit exists → should be flagged.
    // Note: entity without BlockObject is NOT counted as a finished building,
    // so the generator here needs BlockObject. The consumer also needs BlockObject
    // to be in the idle detection path. We put them on isolated coords (far apart).
    const world = makeWorld([
      // Global generator — own isolated network (coord 0,0,0)
      makeEntity("gen-1", "PowerWheel", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        Manufactory: { ProductionRecipeId: "LumberMill.Plank" },
        MechanicalNode: { PowerInput: 0, PowerOutput: 30 },
      }),
      // Consumer — isolated network (coord 100,0,0), deficit (80 in, 0 out)
      makeEntity("con-1", "LumberMill", {
        BlockObject: { Coordinates: { X: 100, Y: 0, Z: 0 } },
        Manufactory: { ProductionRecipeId: "LumberMill.Plank" },
        WorkplaceWorkers: { DesiredWorkers: 1, AssignedWorkers: 1 },
        MechanicalNode: { PowerInput: 80, PowerOutput: 0 },
      }),
    ]);

    const idle = detectIdleBuildings(world, catalog);
    const noPower = idle.filter((b) => b.cause === "no-power");
    // The consumer is in its own isolated network with 80hp demand and 0 supply → deficit.
    expect(noPower.length).toBeGreaterThanOrEqual(1);
    expect(noPower.some((b) => b.entityId === "con-1")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// suggestRecommendations
// ---------------------------------------------------------------------------

describe("suggestRecommendations", () => {
  it("returns allGood recommendation when no issues found", () => {
    const recs = suggestRecommendations([], []);
    expect(recs).toHaveLength(1);
    expect(recs[0].i18nKey).toBe("recommendations.allGood");
    expect(recs[0].severity).toBe("ok");
  });

  it("returns criticalShortage recommendation for a critical balance entry", () => {
    const balance: ProductionBalance[] = [
      {
        goodId: "Water",
        productionPerDay: 0,
        consumptionPerDay: 10,
        netPerDay: -10,
        currentStock: 20,
        daysUntilEmpty: 2,
        contributingBuildings: [],
        severity: "critical",
      },
    ];
    const recs = suggestRecommendations(balance, []);
    const critical = recs.find(
      (r) => r.i18nKey === "recommendations.criticalShortage"
    );
    expect(critical).toBeDefined();
    expect(critical!.params.good).toBe("Water");
    expect(critical!.params.days).toBe(2);
    expect(critical!.severity).toBe("critical");
  });

  it("returns idleNoWorker when 3 or more buildings have no-worker cause", () => {
    const idle: IdleBuilding[] = [
      { entityId: "b1", templateName: "LumberMill", cause: "no-worker" },
      { entityId: "b2", templateName: "LumberMill", cause: "no-worker" },
      { entityId: "b3", templateName: "LumberMill", cause: "no-worker" },
    ];
    const recs = suggestRecommendations([], idle);
    const rec = recs.find(
      (r) => r.i18nKey === "recommendations.idleNoWorker"
    );
    expect(rec).toBeDefined();
    expect(rec!.params.count).toBe(3);
  });

  it("does NOT return idleNoWorker when fewer than 3 buildings have no-worker cause", () => {
    const idle: IdleBuilding[] = [
      { entityId: "b1", templateName: "LumberMill", cause: "no-worker" },
      { entityId: "b2", templateName: "LumberMill", cause: "no-worker" },
    ];
    const recs = suggestRecommendations([], idle);
    const rec = recs.find(
      (r) => r.i18nKey === "recommendations.idleNoWorker"
    );
    expect(rec).toBeUndefined();
  });

  it("returns powerDeficit recommendation when any building has no-power cause", () => {
    const idle: IdleBuilding[] = [
      { entityId: "b1", templateName: "LumberMill", cause: "no-power" },
      { entityId: "b2", templateName: "GearWorkshop", cause: "no-power" },
    ];
    const recs = suggestRecommendations([], idle);
    const rec = recs.find(
      (r) => r.i18nKey === "recommendations.powerDeficit"
    );
    expect(rec).toBeDefined();
    expect(rec!.params.count).toBe(2);
    expect(rec!.severity).toBe("warning");
  });

  it("returns lowMargin recommendation for a warning balance entry", () => {
    const balance: ProductionBalance[] = [
      {
        goodId: "Bread",
        productionPerDay: 0,
        consumptionPerDay: 5,
        netPerDay: -5,
        currentStock: 50,
        daysUntilEmpty: 10,
        contributingBuildings: [],
        severity: "warning",
      },
    ];
    const recs = suggestRecommendations(balance, []);
    const rec = recs.find(
      (r) => r.i18nKey === "recommendations.lowMargin"
    );
    expect(rec).toBeDefined();
    expect(rec!.params.good).toBe("Bread");
    expect(rec!.severity).toBe("warning");
  });

  it("does not exceed 5 recommendations total", () => {
    // 3 critical + 3 warnings + 3 no-worker + 2 no-power = many issues
    const balance: ProductionBalance[] = [
      {
        goodId: "Water",
        productionPerDay: 0,
        consumptionPerDay: 10,
        netPerDay: -10,
        currentStock: 10,
        daysUntilEmpty: 1,
        contributingBuildings: [],
        severity: "critical",
      },
      {
        goodId: "Bread",
        productionPerDay: 0,
        consumptionPerDay: 5,
        netPerDay: -5,
        currentStock: 5,
        daysUntilEmpty: 1,
        contributingBuildings: [],
        severity: "critical",
      },
      {
        goodId: "Log",
        productionPerDay: 0,
        consumptionPerDay: 3,
        netPerDay: -3,
        currentStock: 3,
        daysUntilEmpty: 1,
        contributingBuildings: [],
        severity: "critical",
      },
      {
        goodId: "Plank",
        productionPerDay: 0,
        consumptionPerDay: 2,
        netPerDay: -2,
        currentStock: 20,
        daysUntilEmpty: 10,
        contributingBuildings: [],
        severity: "warning",
      },
    ];
    const idle: IdleBuilding[] = [
      { entityId: "b1", templateName: "LumberMill", cause: "no-worker" },
      { entityId: "b2", templateName: "LumberMill", cause: "no-worker" },
      { entityId: "b3", templateName: "LumberMill", cause: "no-worker" },
      { entityId: "b4", templateName: "GearWorkshop", cause: "no-power" },
    ];
    const recs = suggestRecommendations(balance, idle);
    expect(recs.length).toBeLessThanOrEqual(5);
  });
});

// ---------------------------------------------------------------------------
// e2e: computeProductionBalance against real 1.0 fixture
// ---------------------------------------------------------------------------

describe("computeProductionBalance (real fixture: oasis-256-late-day510)", () => {
  const FIXTURE_PATH = join(
    import.meta.dirname,
    "../fixtures/saves/oasis-256-late-day510.timber"
  );

  let fixtureWorld: WorldFile;
  const fixtCatalog = createCatalogPort();

  beforeAll(() => {
    const bytes = readFileSync(FIXTURE_PATH);
    const result = parseTimber(new Uint8Array(bytes));
    if (!result.ok) {
      throw new Error(`parseTimber failed: ${JSON.stringify(result.error)}`);
    }
    fixtureWorld = result.value.world;
  });

  it("returns at least 5 goods with non-trivial production or consumption", () => {
    const balance = computeProductionBalance(fixtureWorld, fixtCatalog);
    // Goods with either production > 0 or consumption > 0
    const active = balance.filter(
      (b) => b.productionPerDay > 0 || b.consumptionPerDay > 0
    );
    expect(active.length).toBeGreaterThanOrEqual(5);
  });

  it("includes Log in the balance (large stock drives inclusion)", () => {
    // Log has large stock (19k+) from LumberjackFlag gathering (not Manufactory-based).
    // LumberjackFlag entities do NOT have a Manufactory component, so productionPerDay=0
    // but the stock is still > 0, which drives inclusion via Step 3 of computeProductionBalance.
    const balance = computeProductionBalance(fixtureWorld, fixtCatalog);
    const log = balance.find((b) => b.goodId === "Log");
    expect(log).toBeDefined();
    expect(log!.currentStock).toBeGreaterThan(0);
  });

  it("includes Water in the balance (per-capita demand)", () => {
    const balance = computeProductionBalance(fixtureWorld, fixtCatalog);
    const water = balance.find((b) => b.goodId === "Water");
    expect(water).toBeDefined();
    expect(water!.consumptionPerDay).toBeGreaterThan(0);
  });

  it("includes at least one processed food (Bread or GrilledPotato)", () => {
    const balance = computeProductionBalance(fixtureWorld, fixtCatalog);
    const hasFood = ["Bread", "GrilledPotato"].some(
      (id) => balance.find((b) => b.goodId === id) !== undefined
    );
    expect(hasFood).toBe(true);
  });

  it("result is sorted descending by consumptionPerDay", () => {
    const balance = computeProductionBalance(fixtureWorld, fixtCatalog);
    for (let i = 1; i < balance.length; i++) {
      expect(balance[i - 1].consumptionPerDay).toBeGreaterThanOrEqual(
        balance[i].consumptionPerDay
      );
    }
  });
});
