// Tests for world read-port helpers: workers, manufactory, inventory, paused, weather, power.
// Each helper is tested in isolation with synthetic Entity / WorldFile objects.
// No DOM access. No imports from React or Next.js.

import { describe, it, expect } from "vitest";
import { getWorkers } from "@/lib/timberborn/world/workers";
import { getManufactory } from "@/lib/timberborn/world/manufactory";
import {
  getInventoryGoods,
  getGlobalStock,
  getAllStocks,
} from "@/lib/timberborn/world/inventory";
import { isPaused } from "@/lib/timberborn/world/paused";
import { getWeatherCycle } from "@/lib/timberborn/world/weather";
import {
  getPowerNodes,
  computeGlobalPowerDeficit,
} from "@/lib/timberborn/world/power";
import type { Entity, WorldFile } from "@/lib/timberborn/types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeEntity(
  id: string,
  templateName: string,
  components: Record<string, unknown>
): Entity {
  return { Id: id, Template: templateName, Components: components };
}

function makeWorld(entities: Entity[], singletons: Record<string, unknown> = {}): WorldFile {
  return {
    GameVersion: "1.0.13.1",
    // 1.0 schema: MapSize.Size.{X,Y} (nested)
    Singletons: { MapSize: { Size: { X: 4, Y: 4 } }, ...singletons } as WorldFile["Singletons"],
    Entities: entities,
  };
}

// ---------------------------------------------------------------------------
// getWorkers
// ---------------------------------------------------------------------------

describe("getWorkers", () => {
  it("returns null when neither Workplace nor WorkplaceWorkers component is present", () => {
    const entity = makeEntity("e1", "Lodge", {});
    expect(getWorkers(entity)).toBeNull();
  });

  it("reads 1.0 Workplace component with DesiredWorkers only (no AssignedWorkers)", () => {
    const entity = makeEntity("e2", "Grill.Folktails", {
      Workplace: { DesiredWorkers: 2 },
    });
    // No workerIndex provided → assigned defaults to 0 (degraded mode)
    const result = getWorkers(entity);
    expect(result).not.toBeNull();
    expect(result!.desired).toBe(2);
    expect(result!.assigned).toBe(0);
  });

  it("uses workerIndex when provided to get assigned count (1.0 cross-reference)", () => {
    const entity = makeEntity("e3", "Grill.Folktails", {
      Workplace: { DesiredWorkers: 2 },
    });
    const workerIndex = new Map([["e3", 2]]);
    const result = getWorkers(entity, workerIndex);
    expect(result!.desired).toBe(2);
    expect(result!.assigned).toBe(2);
  });

  it("returns assigned=0 when workerIndex does not contain entityId", () => {
    const entity = makeEntity("e4", "LumberMill.Folktails", {
      Workplace: { DesiredWorkers: 1 },
    });
    const workerIndex = new Map<string, number>(); // empty
    const result = getWorkers(entity, workerIndex);
    expect(result!.assigned).toBe(0);
  });

  it("legacy: reads AssignedWorkers as string[] from WorkplaceWorkers (pre-1.0)", () => {
    const entity = makeEntity("e5", "Bakery", {
      WorkplaceWorkers: {
        DesiredWorkers: 2,
        AssignedWorkers: ["beaver-1", "beaver-2"],
      },
    });
    const result = getWorkers(entity);
    expect(result).not.toBeNull();
    expect(result!.desired).toBe(2);
    expect(result!.assigned).toBe(2);
  });

  it("legacy: reads AssignedWorkers as a direct number from WorkplaceWorkers", () => {
    const entity = makeEntity("e6", "LumberMill", {
      WorkplaceWorkers: { DesiredWorkers: 3, AssignedWorkers: 1 },
    });
    const result = getWorkers(entity);
    expect(result!.assigned).toBe(1);
    expect(result!.desired).toBe(3);
  });

  it("returns null when DesiredWorkers is not a number", () => {
    const entity = makeEntity("e7", "LumberMill", {
      Workplace: { DesiredWorkers: "two" },
    });
    expect(getWorkers(entity)).toBeNull();
  });

  it("handles DesiredWorkers = 0 correctly (ratio edge case)", () => {
    const entity = makeEntity("e8", "Flag.Folktails", {
      Workplace: { DesiredWorkers: 0 },
    });
    const result = getWorkers(entity);
    expect(result).not.toBeNull();
    expect(result!.desired).toBe(0);
    expect(result!.assigned).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// getManufactory
// ---------------------------------------------------------------------------

describe("getManufactory", () => {
  it("returns null when Manufactory component is absent", () => {
    const entity = makeEntity("m1", "Lodge", {});
    expect(getManufactory(entity)).toBeNull();
  });

  it("reads CurrentRecipe (1.0 primary field name)", () => {
    const entity = makeEntity("m2", "Grill.Folktails", {
      Manufactory: { CurrentRecipe: "GrilledPotato", ProductionProgress: 0, IngredientsConsumed: false },
    });
    expect(getManufactory(entity)!.recipeId).toBe("GrilledPotato");
  });

  it("falls back to ProductionRecipeId when CurrentRecipe is absent (legacy)", () => {
    const entity = makeEntity("m2b", "Bakery", {
      Manufactory: { ProductionRecipeId: "Bakery.Bread" },
    });
    expect(getManufactory(entity)!.recipeId).toBe("Bakery.Bread");
  });

  it("falls back to CurrentRecipeId when earlier fields are absent", () => {
    const entity = makeEntity("m3", "LumberMill", {
      Manufactory: { CurrentRecipeId: "LumberMill.Plank" },
    });
    expect(getManufactory(entity)!.recipeId).toBe("LumberMill.Plank");
  });

  it("falls back to RecipeId as fourth priority", () => {
    const entity = makeEntity("m4", "GearWorkshop", {
      Manufactory: { RecipeId: "GearWorkshop.Gear" },
    });
    expect(getManufactory(entity)!.recipeId).toBe("GearWorkshop.Gear");
  });

  it("returns recipeId === null when no recipe field is present", () => {
    const entity = makeEntity("m5", "Bakery", {
      Manufactory: { ProductionProgress: 0 },
    });
    expect(getManufactory(entity)!.recipeId).toBeNull();
  });

  it("returns recipeId === null when recipe field is an empty string", () => {
    const entity = makeEntity("m6", "Bakery", {
      Manufactory: { CurrentRecipe: "" },
    });
    expect(getManufactory(entity)!.recipeId).toBeNull();
  });

  it("reads productionProgress and ingredientsConsumed (1.0 fields)", () => {
    const entity = makeEntity("m7", "ExplosivesFactory.Folktails", {
      Manufactory: { CurrentRecipe: "Explosives", ProductionProgress: 0.028, IngredientsConsumed: true },
    });
    const result = getManufactory(entity)!;
    expect(result.productionProgress).toBeCloseTo(0.028);
    expect(result.ingredientsConsumed).toBe(true);
  });

  it("productionProgress defaults to 0 when absent", () => {
    const entity = makeEntity("m8", "Grill.Folktails", {
      Manufactory: { CurrentRecipe: "GrilledPotato" },
    });
    expect(getManufactory(entity)!.productionProgress).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// getInventoryGoods
// ---------------------------------------------------------------------------

describe("getInventoryGoods", () => {
  it("returns [] when no Inventory:* components are present", () => {
    const entity = makeEntity("i1", "Lodge", {});
    expect(getInventoryGoods(entity)).toEqual([]);
  });

  it("parses 1.0 Inventory:Stockpile shape — Storage.Goods with Good as plain string", () => {
    const entity = makeEntity("i2", "LargePile.Folktails", {
      "Inventory:Stockpile": {
        Storage: { Goods: [
          { Good: "Log", Amount: 180 },
          { Good: "Plank", Amount: 50 },
        ]},
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ goodId: "Log", amount: 180 });
    expect(result[1]).toEqual({ goodId: "Plank", amount: 50 });
  });

  it("parses 1.0 Inventory:Manufactory shape", () => {
    const entity = makeEntity("i3", "WaterPump.Folktails", {
      "Inventory:Manufactory": {
        Storage: { Goods: [{ Good: "Water", Amount: 12 }] },
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ goodId: "Water", amount: 12 });
  });

  it("aggregates goods across multiple Inventory:* subtypes", () => {
    const entity = makeEntity("i4", "Grill.Folktails", {
      "Inventory:Manufactory": {
        Storage: { Goods: [{ Good: "Potato", Amount: 5 }] },
      },
      "Inventory:SimpleOutputInventory": {
        Storage: { Goods: [{ Good: "GrilledPotato", Amount: 8 }] },
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(2);
    expect(result.find(r => r.goodId === "Potato")?.amount).toBe(5);
    expect(result.find(r => r.goodId === "GrilledPotato")?.amount).toBe(8);
  });

  it("excludes Inventory:ConstructionSite from usable stock", () => {
    const entity = makeEntity("i5", "Lodge.Folktails", {
      "Inventory:ConstructionSite": {
        Storage: { Goods: [{ Good: "Log", Amount: 12 }] },
      },
    });
    expect(getInventoryGoods(entity)).toEqual([]);
  });

  it("legacy: parses nested { Good: { Id }, Amount } shape in plain Inventory", () => {
    const entity = makeEntity("i6", "Bakery", {
      Inventory: {
        Storage: [
          { Good: { Id: "Log" }, Amount: 10 },
        ],
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ goodId: "Log", amount: 10 });
  });

  it("legacy: parses flat { GoodId, Amount } shape in plain Inventory", () => {
    const entity = makeEntity("i7", "Warehouse", {
      Inventory: {
        Storage: [{ GoodId: "MetalBlock", Amount: 20 }],
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ goodId: "MetalBlock", amount: 20 });
  });

  it("skips items with negative Amount", () => {
    const entity = makeEntity("i8", "Grill.Folktails", {
      "Inventory:Stockpile": {
        Storage: { Goods: [
          { Good: "Bread", Amount: -1 },
          { Good: "Log", Amount: 5 },
        ]},
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(1);
    expect(result[0].goodId).toBe("Log");
  });
});

// ---------------------------------------------------------------------------
// getGlobalStock
// ---------------------------------------------------------------------------

describe("getGlobalStock", () => {
  it("sums a good across multiple entity inventories (1.0 namespaced)", () => {
    const world = makeWorld([
      makeEntity("a1", "LargePile.Folktails", {
        "Inventory:Stockpile": { Storage: { Goods: [{ Good: "Log", Amount: 10 }] } },
      }),
      makeEntity("a2", "LargePile.Folktails", {
        "Inventory:Stockpile": { Storage: { Goods: [{ Good: "Log", Amount: 15 }] } },
      }),
    ]);
    expect(getGlobalStock(world, "Log")).toBe(25);
  });

  it("returns 0 when no entity holds the requested good", () => {
    const world = makeWorld([
      makeEntity("a3", "LargePile.Folktails", {
        "Inventory:Stockpile": { Storage: { Goods: [{ Good: "Plank", Amount: 8 }] } },
      }),
    ]);
    expect(getGlobalStock(world, "Log")).toBe(0);
  });

  it("does not count Inventory:ConstructionSite goods", () => {
    const world = makeWorld([
      makeEntity("a4", "Lodge.Folktails", {
        "Inventory:ConstructionSite": { Storage: { Goods: [{ Good: "Log", Amount: 12 }] } },
      }),
    ]);
    expect(getGlobalStock(world, "Log")).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// getAllStocks
// ---------------------------------------------------------------------------

describe("getAllStocks", () => {
  it("aggregates multiple goods from multiple entities into a map (1.0 namespaced)", () => {
    const world = makeWorld([
      makeEntity("s1", "LargePile.Folktails", {
        "Inventory:Stockpile": {
          Storage: { Goods: [
            { Good: "Log", Amount: 10 },
            { Good: "Plank", Amount: 4 },
          ]},
        },
      }),
      makeEntity("s2", "LumberMill.Folktails", {
        "Inventory:Manufactory": {
          Storage: { Goods: [{ Good: "Log", Amount: 6 }] },
        },
      }),
    ]);
    const stocks = getAllStocks(world);
    expect(stocks.get("Log")).toBe(16);
    expect(stocks.get("Plank")).toBe(4);
  });

  it("returns an empty Map when no entities have inventories", () => {
    const world = makeWorld([makeEntity("s3", "Lodge", {})]);
    expect(getAllStocks(world).size).toBe(0);
  });

  it("does not include Inventory:ConstructionSite goods in result", () => {
    const world = makeWorld([
      makeEntity("s4", "Lodge.Folktails", {
        "Inventory:ConstructionSite": { Storage: { Goods: [{ Good: "Log", Amount: 12 }] } },
        "Inventory:Stockpile": { Storage: { Goods: [{ Good: "Plank", Amount: 5 }] } },
      }),
    ]);
    const stocks = getAllStocks(world);
    expect(stocks.get("Log")).toBeUndefined();
    expect(stocks.get("Plank")).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// isPaused
// ---------------------------------------------------------------------------

describe("isPaused", () => {
  it("returns true when PausableBuilding.Paused is true (1.0)", () => {
    const entity = makeEntity("p1", "GathererFlag.Folktails", { PausableBuilding: { Paused: true } });
    expect(isPaused(entity)).toBe(true);
  });

  it("returns false when PausableBuilding.Paused is false (1.0)", () => {
    const entity = makeEntity("p2", "GathererFlag.Folktails", { PausableBuilding: { Paused: false } });
    expect(isPaused(entity)).toBe(false);
  });

  it("returns true when legacy Pausable.Paused is true (pre-1.0 fallback)", () => {
    const entity = makeEntity("p3", "Bakery", { Pausable: { Paused: true } });
    expect(isPaused(entity)).toBe(true);
  });

  it("returns false when legacy Pausable.Paused is false", () => {
    const entity = makeEntity("p4", "Bakery", { Pausable: { Paused: false } });
    expect(isPaused(entity)).toBe(false);
  });

  it("returns false when neither PausableBuilding nor Pausable component is present", () => {
    const entity = makeEntity("p5", "Lodge", {});
    expect(isPaused(entity)).toBe(false);
  });

  it("returns false when Paused is not a boolean", () => {
    const entity = makeEntity("p6", "Bakery", { PausableBuilding: { Paused: 1 } });
    expect(isPaused(entity)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// getWeatherCycle
// ---------------------------------------------------------------------------

describe("getWeatherCycle", () => {
  it("returns null when WeatherDurationService singleton is absent", () => {
    const world = makeWorld([]);
    expect(getWeatherCycle(world)).toBeNull();
  });

  it("reads a complete singleton correctly", () => {
    const world = makeWorld([], {
      WeatherDurationService: {
        IsDrought: true,
        IsBadtide: false,
        CycleDayNumber: 2,
        CycleLength: 14,
        DroughtDuration: 8,
      },
    });
    const result = getWeatherCycle(world);
    expect(result).not.toBeNull();
    expect(result!.isDrought).toBe(true);
    expect(result!.isBadtide).toBe(false);
    expect(result!.cycleDayNumber).toBe(2);
    expect(result!.cycleLength).toBe(14);
    expect(result!.droughtDuration).toBe(8);
  });

  it("returns null for numeric fields that are missing (partial singleton)", () => {
    const world = makeWorld([], {
      WeatherDurationService: { IsDrought: false },
    });
    const result = getWeatherCycle(world);
    expect(result).not.toBeNull();
    expect(result!.cycleDayNumber).toBeNull();
    expect(result!.cycleLength).toBeNull();
    expect(result!.droughtDuration).toBeNull();
  });

  it("defaults boolean fields to false when absent", () => {
    const world = makeWorld([], {
      WeatherDurationService: { CycleDayNumber: 3 },
    });
    const result = getWeatherCycle(world);
    expect(result!.isDrought).toBe(false);
    expect(result!.isBadtide).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// getPowerNodes
// ---------------------------------------------------------------------------

describe("getPowerNodes", () => {
  it("returns [] when no entities have MechanicalNode", () => {
    const world = makeWorld([makeEntity("pw1", "Lodge", {})]);
    expect(getPowerNodes(world)).toHaveLength(0);
  });

  it("collects entities with valid MechanicalNode", () => {
    const world = makeWorld([
      makeEntity("pw2", "WaterWheel", {
        MechanicalNode: { PowerInput: 0, PowerOutput: 120 },
      }),
      makeEntity("pw3", "LumberMill", {
        MechanicalNode: { PowerInput: 40, PowerOutput: 0 },
      }),
    ]);
    const nodes = getPowerNodes(world);
    expect(nodes).toHaveLength(2);
    expect(nodes[0].entityId).toBe("pw2");
    expect(nodes[0].output).toBe(120);
    expect(nodes[1].input).toBe(40);
  });

  it("skips entities where PowerInput or PowerOutput is not a number", () => {
    const world = makeWorld([
      makeEntity("pw4", "BrokenNode", {
        MechanicalNode: { PowerInput: "lots", PowerOutput: 0 },
      }),
    ]);
    expect(getPowerNodes(world)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// computeGlobalPowerDeficit
// ---------------------------------------------------------------------------

describe("computeGlobalPowerDeficit", () => {
  it("returns zero totals and hasDeficit=false when no entities have power nodes", () => {
    const world = makeWorld([]);
    const result = computeGlobalPowerDeficit(world);
    expect(result.totalOutput).toBe(0);
    expect(result.totalInput).toBe(0);
    expect(result.hasDeficit).toBe(false);
  });

  it("detects no deficit when output >= input", () => {
    const world = makeWorld([
      makeEntity("d1", "WaterWheel", {
        MechanicalNode: { PowerInput: 0, PowerOutput: 200 },
      }),
      makeEntity("d2", "LumberMill", {
        MechanicalNode: { PowerInput: 80, PowerOutput: 0 },
      }),
    ]);
    const result = computeGlobalPowerDeficit(world);
    expect(result.totalOutput).toBe(200);
    expect(result.totalInput).toBe(80);
    expect(result.hasDeficit).toBe(false);
  });

  it("detects deficit when output < input", () => {
    const world = makeWorld([
      makeEntity("d3", "WaterWheel", {
        MechanicalNode: { PowerInput: 0, PowerOutput: 50 },
      }),
      makeEntity("d4", "LumberMill", {
        MechanicalNode: { PowerInput: 80, PowerOutput: 0 },
      }),
      makeEntity("d5", "GearWorkshop", {
        MechanicalNode: { PowerInput: 40, PowerOutput: 0 },
      }),
    ]);
    const result = computeGlobalPowerDeficit(world);
    expect(result.totalOutput).toBe(50);
    expect(result.totalInput).toBe(120);
    expect(result.deficit).toBe(70);
    expect(result.hasDeficit).toBe(true);
  });
});
