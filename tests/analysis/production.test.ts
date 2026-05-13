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

import { describe, it, expect } from "vitest";
import { computeProductionBalance } from "@/lib/timberborn/analysis/production/compute-balance";
import { detectIdleBuildings } from "@/lib/timberborn/analysis/production/detect-idle";
import { suggestRecommendations } from "@/lib/timberborn/analysis/production/suggest-recommendations";
import { createCatalogPort } from "@/lib/timberborn/analysis/production/ports";
import type { IdleBuilding, ProductionBalance } from "@/lib/timberborn/analysis/production/types";
import type { WorldFile } from "@/lib/timberborn/types";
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
    Singletons: {
      MapSize: { X: 4, Y: 4 },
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
  return { Id: id, TemplateName: templateName, Components: components };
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

  const components: Record<string, unknown> = {
    Buildable: { IsFinished: finished },
  };

  if (recipeId !== undefined) {
    if (recipeId === null) {
      components["Manufactory"] = {};
    } else {
      components["Manufactory"] = { ProductionRecipeId: recipeId };
    }
  }

  if (desired !== undefined) {
    if (assignedIds !== undefined) {
      components["WorkplaceWorkers"] = {
        DesiredWorkers: desired,
        AssignedWorkers: assignedIds,
      };
    } else {
      components["WorkplaceWorkers"] = {
        DesiredWorkers: desired,
        AssignedWorkers: assigned ?? 0,
      };
    }
  }

  if (inventory !== undefined && inventory.length > 0) {
    components["Inventory"] = {
      Storage: inventory.map((i) => ({ Good: { Id: i.goodId }, Amount: i.amount })),
    };
  }

  if (power !== undefined) {
    components["MechanicalNode"] = { PowerInput: power.input, PowerOutput: power.output };
  }

  if (paused !== undefined) {
    components["Pausable"] = { Paused: paused };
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
        Buildable: { IsFinished: true },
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

  it("returns effectiveRate=0 for cycleHours:null recipe (IndustrialLumberMill)", () => {
    const world = makeWorld([
      makeManufactory("bld-1", "IndustrialLumberMill", {
        recipeId: "IndustrialLumberMill.Plank",
        desired: 1,
        assigned: 1,
      }),
    ]);

    const result = computeProductionBalance(world, catalog);
    // The accumulator entry for Plank may still be created (production=0, consumption=0).
    // What matters is that the production rate is 0 — the building does not contribute.
    const plankBalance = result.find((b) => b.goodId === "Plank");
    if (plankBalance !== undefined) {
      // Production must be 0 when cycleHours is null.
      expect(plankBalance.productionPerDay).toBe(0);
      // No contributing buildings (rate was 0, so building was not listed).
      expect(plankBalance.contributingBuildings).toHaveLength(0);
    }
    // severity=ok since net>=0 (0 - 0 = 0)
    if (plankBalance !== undefined) {
      expect(plankBalance.severity).toBe("ok");
    }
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
          Buildable: { IsFinished: true },
          Inventory: {
            Storage: [{ Good: { Id: "Bread" }, Amount: 100 }],
          },
        }),
      ],
      {
        PopulationService: {
          NumberOfAdults: 10,
          NumberOfChildren: 0,
          NumberOfBots: 0,
        },
      }
    );

    const result = computeProductionBalance(world, catalog);
    const breadBalance = result.find((b) => b.goodId === "Bread");
    expect(breadBalance).toBeDefined();
    expect(breadBalance!.consumptionPerDay).toBeCloseTo(10 * ADULT_FOOD_PER_DAY, 5);
  });

  it("assigns food demand to first alphabetical food good when none has stock", () => {
    // 5 adults, no food in inventory → demand assigned to FOOD_GOOD_IDS[0]
    const world = makeWorld([], {
      PopulationService: {
        NumberOfAdults: 5,
        NumberOfChildren: 0,
        NumberOfBots: 0,
      },
    });

    const result = computeProductionBalance(world, catalog);
    const firstFoodId = [...FOOD_GOOD_IDS].sort()[0];
    const firstFoodBalance = result.find((b) => b.goodId === firstFoodId);
    expect(firstFoodBalance).toBeDefined();
    expect(firstFoodBalance!.consumptionPerDay).toBeCloseTo(5 * ADULT_FOOD_PER_DAY, 5);
  });

  it("assigns water demand to WATER_GOOD_ID", () => {
    const world = makeWorld([], {
      PopulationService: {
        NumberOfAdults: 4,
        NumberOfChildren: 0,
        NumberOfBots: 0,
      },
    });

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
          Buildable: { IsFinished: true },
          Inventory: { Storage: [{ Good: { Id: "Water" }, Amount: 50 }] },
        }),
      ],
      {
        PopulationService: {
          NumberOfAdults: 1,
          NumberOfChildren: 0,
          NumberOfBots: 0,
        },
      }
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
          Buildable: { IsFinished: true },
          Inventory: { Storage: [{ Good: { Id: "Water" }, Amount: 20 }] },
        }),
      ],
      {
        PopulationService: {
          NumberOfAdults: 10,
          NumberOfChildren: 0,
          NumberOfBots: 0,
        },
      }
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
          Buildable: { IsFinished: true },
          Inventory: {
            Storage: [
              { Good: { Id: "Water" }, Amount: 500 },
              { Good: { Id: "Bread" }, Amount: 500 },
            ],
          },
        }),
      ],
      {
        PopulationService: {
          NumberOfAdults: 10,
          NumberOfChildren: 0,
          NumberOfBots: 0,
        },
      }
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
      ],
      {
        PopulationService: {
          NumberOfAdults: 5,
          NumberOfChildren: 2,
          NumberOfBots: 0,
        },
      }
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
        Buildable: { IsFinished: true },
        // No Manufactory, not paused
      }),
    ]);
    expect(detectIdleBuildings(world, catalog)).toHaveLength(0);
  });

  it("reports a non-production building that is paused", () => {
    const world = makeWorld([
      makeEntity("lodge-1", "Lodge", {
        Buildable: { IsFinished: true },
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
});

// ---------------------------------------------------------------------------
// suggestRecommendations
// ---------------------------------------------------------------------------

describe("suggestRecommendations", () => {
  it("returns allGood recommendation when no issues found", () => {
    const recs = suggestRecommendations([], []);
    expect(recs).toHaveLength(1);
    expect(recs[0].i18nKey).toBe("dashboard.production.recommendations.allGood");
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
      (r) => r.i18nKey === "dashboard.production.recommendations.criticalShortage"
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
      (r) => r.i18nKey === "dashboard.production.recommendations.idleNoWorker"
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
      (r) => r.i18nKey === "dashboard.production.recommendations.idleNoWorker"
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
      (r) => r.i18nKey === "dashboard.production.recommendations.powerDeficit"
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
      (r) => r.i18nKey === "dashboard.production.recommendations.lowMargin"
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
