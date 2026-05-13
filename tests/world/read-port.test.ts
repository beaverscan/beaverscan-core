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
  return { Id: id, TemplateName: templateName, Components: components };
}

function makeWorld(entities: Entity[], singletons: Record<string, unknown> = {}): WorldFile {
  return {
    GameVersion: "1.0.13.1",
    Singletons: { MapSize: { X: 4, Y: 4 }, ...singletons } as WorldFile["Singletons"],
    Entities: entities,
  };
}

// ---------------------------------------------------------------------------
// getWorkers
// ---------------------------------------------------------------------------

describe("getWorkers", () => {
  it("returns null when WorkplaceWorkers component is absent", () => {
    const entity = makeEntity("e1", "Lodge", {});
    expect(getWorkers(entity)).toBeNull();
  });

  it("reads AssignedWorkers as string[] and counts by array length", () => {
    const entity = makeEntity("e2", "Bakery", {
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

  it("reads AssignedWorkers as a direct number", () => {
    const entity = makeEntity("e3", "LumberMill", {
      WorkplaceWorkers: { DesiredWorkers: 3, AssignedWorkers: 1 },
    });
    const result = getWorkers(entity);
    expect(result!.assigned).toBe(1);
    expect(result!.desired).toBe(3);
  });

  it("treats absent AssignedWorkers field as 0", () => {
    const entity = makeEntity("e4", "LumberMill", {
      WorkplaceWorkers: { DesiredWorkers: 2 },
    });
    const result = getWorkers(entity);
    expect(result!.assigned).toBe(0);
  });

  it("treats malformed AssignedWorkers (object) as 0", () => {
    const entity = makeEntity("e5", "LumberMill", {
      WorkplaceWorkers: {
        DesiredWorkers: 2,
        AssignedWorkers: { ids: ["x"] }, // object, not array/number
      },
    });
    const result = getWorkers(entity);
    expect(result!.assigned).toBe(0);
  });

  it("returns null when DesiredWorkers is not a number", () => {
    const entity = makeEntity("e6", "LumberMill", {
      WorkplaceWorkers: { DesiredWorkers: "two", AssignedWorkers: 0 },
    });
    expect(getWorkers(entity)).toBeNull();
  });

  it("handles DesiredWorkers = 0 correctly (ratio edge case)", () => {
    const entity = makeEntity("e7", "Flag", {
      WorkplaceWorkers: { DesiredWorkers: 0, AssignedWorkers: 0 },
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

  it("reads ProductionRecipeId (primary field name)", () => {
    const entity = makeEntity("m2", "Bakery", {
      Manufactory: { ProductionRecipeId: "Bakery.Bread" },
    });
    expect(getManufactory(entity)!.recipeId).toBe("Bakery.Bread");
  });

  it("falls back to CurrentRecipeId when ProductionRecipeId is absent", () => {
    const entity = makeEntity("m3", "LumberMill", {
      Manufactory: { CurrentRecipeId: "LumberMill.Plank" },
    });
    expect(getManufactory(entity)!.recipeId).toBe("LumberMill.Plank");
  });

  it("falls back to RecipeId as third priority", () => {
    const entity = makeEntity("m4", "GearWorkshop", {
      Manufactory: { RecipeId: "GearWorkshop.Gear" },
    });
    expect(getManufactory(entity)!.recipeId).toBe("GearWorkshop.Gear");
  });

  it("returns recipeId === null when no recipe field is present", () => {
    const entity = makeEntity("m5", "Bakery", {
      Manufactory: { IsWorking: false },
    });
    expect(getManufactory(entity)!.recipeId).toBeNull();
  });

  it("returns recipeId === null when recipe field is an empty string", () => {
    const entity = makeEntity("m6", "Bakery", {
      Manufactory: { ProductionRecipeId: "" },
    });
    expect(getManufactory(entity)!.recipeId).toBeNull();
  });

  it("reads IsWorking flag correctly", () => {
    const entity = makeEntity("m7", "LumberMill", {
      Manufactory: { ProductionRecipeId: "LumberMill.Plank", IsWorking: true },
    });
    expect(getManufactory(entity)!.isWorking).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// getInventoryGoods
// ---------------------------------------------------------------------------

describe("getInventoryGoods", () => {
  it("returns [] when Inventory component is absent", () => {
    const entity = makeEntity("i1", "Lodge", {});
    expect(getInventoryGoods(entity)).toEqual([]);
  });

  it("parses nested { Good: { Id }, Amount } shape", () => {
    const entity = makeEntity("i2", "Bakery", {
      Inventory: {
        Storage: [
          { Good: { Id: "Log" }, Amount: 10 },
          { Good: { Id: "Plank" }, Amount: 5 },
        ],
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ goodId: "Log", amount: 10 });
    expect(result[1]).toEqual({ goodId: "Plank", amount: 5 });
  });

  it("parses flat { GoodId, Amount } shape", () => {
    const entity = makeEntity("i3", "Warehouse", {
      Inventory: {
        Storage: [
          { GoodId: "MetalBlock", Amount: 20 },
        ],
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ goodId: "MetalBlock", amount: 20 });
  });

  it("falls back to Goods field when Storage is absent", () => {
    const entity = makeEntity("i4", "Warehouse", {
      Inventory: {
        Goods: [{ Good: { Id: "Gear" }, Amount: 3 }],
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(1);
    expect(result[0].goodId).toBe("Gear");
  });

  it("falls back to Contents field when Storage and Goods are absent", () => {
    const entity = makeEntity("i5", "Warehouse", {
      Inventory: {
        Contents: [{ GoodId: "Science", Amount: 1 }],
      },
    });
    const result = getInventoryGoods(entity);
    expect(result).toHaveLength(1);
    expect(result[0].goodId).toBe("Science");
  });

  it("skips items with negative Amount", () => {
    const entity = makeEntity("i6", "Bakery", {
      Inventory: {
        Storage: [
          { Good: { Id: "Bread" }, Amount: -1 },
          { Good: { Id: "Log" }, Amount: 5 },
        ],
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
  it("sums a good across multiple entity inventories", () => {
    const world = makeWorld([
      makeEntity("a1", "Warehouse", {
        Inventory: { Storage: [{ Good: { Id: "Log" }, Amount: 10 }] },
      }),
      makeEntity("a2", "Warehouse", {
        Inventory: { Storage: [{ Good: { Id: "Log" }, Amount: 15 }] },
      }),
    ]);
    expect(getGlobalStock(world, "Log")).toBe(25);
  });

  it("returns 0 when no entity holds the requested good", () => {
    const world = makeWorld([
      makeEntity("a3", "Warehouse", {
        Inventory: { Storage: [{ Good: { Id: "Plank" }, Amount: 8 }] },
      }),
    ]);
    expect(getGlobalStock(world, "Log")).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// getAllStocks
// ---------------------------------------------------------------------------

describe("getAllStocks", () => {
  it("aggregates multiple goods from multiple entities into a map", () => {
    const world = makeWorld([
      makeEntity("s1", "Warehouse", {
        Inventory: {
          Storage: [
            { Good: { Id: "Log" }, Amount: 10 },
            { Good: { Id: "Plank" }, Amount: 4 },
          ],
        },
      }),
      makeEntity("s2", "Sawmill", {
        Inventory: {
          Storage: [{ Good: { Id: "Log" }, Amount: 6 }],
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
});

// ---------------------------------------------------------------------------
// isPaused
// ---------------------------------------------------------------------------

describe("isPaused", () => {
  it("returns true when Pausable.Paused is true", () => {
    const entity = makeEntity("p1", "Bakery", { Pausable: { Paused: true } });
    expect(isPaused(entity)).toBe(true);
  });

  it("returns false when Pausable.Paused is false", () => {
    const entity = makeEntity("p2", "Bakery", { Pausable: { Paused: false } });
    expect(isPaused(entity)).toBe(false);
  });

  it("returns false when Pausable component is absent", () => {
    const entity = makeEntity("p3", "Lodge", {});
    expect(isPaused(entity)).toBe(false);
  });

  it("returns false when Paused is not a boolean", () => {
    const entity = makeEntity("p4", "Bakery", { Pausable: { Paused: 1 } });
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
