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
  getPowerShafts,
  getBuildingFootprintTiles,
  computeGlobalPowerDeficit,
} from "@/lib/timberborn/world/power";
import type { Coords } from "@/lib/timberborn/world/coordinates";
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
// getPowerNodes — 1.0 schema (template-based, no MechanicalNode component)
//
// In Timberborn 1.0, power is NOT stored in entity Components.
// getPowerNodes reads finished buildings (BlockObject present, no ConstructionSite)
// and derives HP values from template names via KNOWN_POWER_HP.
// ---------------------------------------------------------------------------

describe("getPowerNodes", () => {
  it("returns [] when no entities are power buildings", () => {
    const world = makeWorld([makeEntity("pw1", "Lodge.Folktails", { BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } } })]);
    expect(getPowerNodes(world)).toHaveLength(0);
  });

  it("collects finished power building entities by template name (1.0 schema)", () => {
    const world = makeWorld([
      // WaterWheel.Folktails = 80hp output, no ConstructionSite = finished
      makeEntity("pw2", "WaterWheel.Folktails", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [{ Good: "Log", Amount: 50 }] } },
      }),
      // LumberMill.Folktails = 50hp input, no ConstructionSite = finished
      makeEntity("pw3", "LumberMill.Folktails", {
        BlockObject: { Coordinates: { X: 1, Y: 0, Z: 0 } },
        Workplace: { DesiredWorkers: 1 },
        Manufactory: { CurrentRecipe: "Plank", ProductionProgress: 0.0 },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
    ]);
    const nodes = getPowerNodes(world);
    expect(nodes).toHaveLength(2);
    const waterWheelNode = nodes.find((n) => n.entityId === "pw2");
    const lumberMillNode = nodes.find((n) => n.entityId === "pw3");
    expect(waterWheelNode).toBeDefined();
    expect(waterWheelNode!.output).toBe(80); // WaterWheel = 80hp
    expect(lumberMillNode).toBeDefined();
    expect(lumberMillNode!.input).toBe(50);  // LumberMill = 50hp
  });

  it("excludes under-construction power buildings (have ConstructionSite component)", () => {
    const world = makeWorld([
      // Under construction = has ConstructionSite component → excluded
      makeEntity("pw-uc", "WaterWheel.Folktails", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        ConstructionSite: { BuildTimeProgressInHours: 0 },
        "Inventory:ConstructionSite": { Storage: { Goods: [{ Good: "Log", Amount: 50 }] } },
      }),
      // Finished WaterWheel — included
      makeEntity("pw-done", "WaterWheel.Folktails", {
        BlockObject: { Coordinates: { X: 5, Y: 0, Z: 0 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [{ Good: "Log", Amount: 50 }] } },
      }),
    ]);
    const nodes = getPowerNodes(world);
    expect(nodes).toHaveLength(1);
    expect(nodes[0].entityId).toBe("pw-done");
  });

  it("excludes shafts (output=0, input=0) from returned nodes", () => {
    const world = makeWorld([
      makeEntity("shaft-1", "PowerShaft.Folktails", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
      makeEntity("ww-1", "WaterWheel.Folktails", {
        BlockObject: { Coordinates: { X: 1, Y: 0, Z: 0 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
    ]);
    const nodes = getPowerNodes(world);
    // Only WaterWheel is included; shaft is excluded (output=0, input=0)
    expect(nodes).toHaveLength(1);
    expect(nodes[0].entityId).toBe("ww-1");
  });
});

// ---------------------------------------------------------------------------
// getPowerShafts — returns ShaftTile records for finished shaft entities
// ---------------------------------------------------------------------------

describe("getPowerShafts", () => {
  it("returns [] when no entities are shafts", () => {
    const world = makeWorld([
      makeEntity("e1", "Lodge.Folktails", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
      }),
    ]);
    expect(getPowerShafts(world)).toHaveLength(0);
  });

  it("returns one ShaftTile per finished PowerShaft entity", () => {
    const world = makeWorld([
      makeEntity("sh-1", "PowerShaft.Folktails", {
        BlockObject: { Coordinates: { X: 5, Y: 3, Z: 2 }, Orientation: "Cw90" },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
      makeEntity("sh-2", "VerticalPowerShaft.Folktails", {
        BlockObject: { Coordinates: { X: 5, Y: 3, Z: 3 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
    ]);
    const tiles = getPowerShafts(world);
    expect(tiles).toHaveLength(2);
    const ids = tiles.map((t) => t.entityId);
    expect(ids).toContain("sh-1");
    expect(ids).toContain("sh-2");
  });

  it("excludes under-construction shafts (have plain ConstructionSite component)", () => {
    const world = makeWorld([
      makeEntity("sh-uc", "PowerShaft.Folktails", {
        BlockObject: { Coordinates: { X: 1, Y: 1, Z: 1 } },
        ConstructionSite: { BuildTimeProgressInHours: 0 },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
      makeEntity("sh-done", "PowerShaft.Folktails", {
        BlockObject: { Coordinates: { X: 2, Y: 1, Z: 1 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
    ]);
    const tiles = getPowerShafts(world);
    expect(tiles).toHaveLength(1);
    expect(tiles[0].entityId).toBe("sh-done");
  });

  it("returns correct coordinate values for each shaft tile", () => {
    const world = makeWorld([
      makeEntity("sh-coord", "PowerShaft.Folktails", {
        BlockObject: { Coordinates: { X: 42, Y: 17, Z: 9 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
    ]);
    const tiles = getPowerShafts(world);
    expect(tiles).toHaveLength(1);
    expect(tiles[0].coords).toEqual({ X: 42, Y: 17, Z: 9 } satisfies Coords);
  });

  it("non-shaft power buildings are not included", () => {
    const world = makeWorld([
      makeEntity("ww", "WaterWheel.Folktails", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
    ]);
    expect(getPowerShafts(world)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// getBuildingFootprintTiles — expands origin into implicit bounding-box footprint
// ---------------------------------------------------------------------------

describe("getBuildingFootprintTiles", () => {
  const origin: Coords = { X: 10, Y: 10, Z: 5 };

  it("WaterWheel includes origin at Z=5 AND axle tile at Z=6 (H=2)", () => {
    const tiles = getBuildingFootprintTiles("WaterWheel.Folktails", origin);
    // WaterWheel: W=1, D=1, H=2, radius=0 → only (10,10,5) and (10,10,6)
    expect(tiles).toHaveLength(2);
    const zValues = tiles.map((t) => t.Z).sort((a, b) => a - b);
    expect(zValues).toEqual([5, 6]);
    expect(tiles.every((t) => t.X === 10 && t.Y === 10)).toBe(true);
  });

  it("WindTurbine (2×2) expands to 3×3 bounding box at single Z level", () => {
    const tiles = getBuildingFootprintTiles("WindTurbine.Folktails", origin);
    // W=2, D=2, H=1, radius=1 → (2×1+1)² = 9 tiles at Z=5
    expect(tiles).toHaveLength(9);
    expect(tiles.every((t) => t.Z === 5)).toBe(true);
    // All tiles should be within radius 1 of origin in XY
    for (const t of tiles) {
      expect(Math.abs(t.X - 10)).toBeLessThanOrEqual(1);
      expect(Math.abs(t.Y - 10)).toBeLessThanOrEqual(1);
    }
  });

  it("LargeWindTurbine (3×3) expands to 5×5 bounding box at single Z level", () => {
    const tiles = getBuildingFootprintTiles("LargeWindTurbine.Folktails", origin);
    // W=3, D=3, H=1, radius=2 → 5×5 = 25 tiles at Z=5
    expect(tiles).toHaveLength(25);
    expect(tiles.every((t) => t.Z === 5)).toBe(true);
  });

  it("GeothermalEngine (2×4) expands with radius=3 (max(2,4)-1=3) at single Z level", () => {
    const tiles = getBuildingFootprintTiles("GeothermalEngine.Folktails", origin);
    // W=2, D=4, H=1, radius=3 → 7×7 = 49 tiles at Z=5
    expect(tiles).toHaveLength(49);
    // Should include tile at +3 offset (reaching far edge of 4-deep footprint)
    expect(tiles.some((t) => t.X === 10 + 3 && t.Y === 10 && t.Z === 5)).toBe(true);
    expect(tiles.some((t) => t.X === 10 - 3 && t.Y === 10 && t.Z === 5)).toBe(true);
  });

  it("LargeWaterWheel (2×2, H=2) expands to 3×3×2 = 18 tiles", () => {
    const tiles = getBuildingFootprintTiles("LargeWaterWheel.IronTeeth", origin);
    // W=2, D=2, H=2, radius=1 → 9 tiles × 2 Z levels = 18 tiles
    expect(tiles).toHaveLength(18);
    const zSet = new Set(tiles.map((t) => t.Z));
    expect(zSet.has(5)).toBe(true);
    expect(zSet.has(6)).toBe(true);
  });

  it("unknown template returns single origin tile (tolerant fallback)", () => {
    const tiles = getBuildingFootprintTiles("FutureMod.Building", origin);
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toEqual({ X: 10, Y: 10, Z: 5 } satisfies Coords);
  });

  it("faction suffix is stripped before lookup (WaterWheel.Folktails == WaterWheel)", () => {
    const withSuffix = getBuildingFootprintTiles("WaterWheel.Folktails", origin);
    const withoutSuffix = getBuildingFootprintTiles("WaterWheel", origin);
    expect(withSuffix).toEqual(withoutSuffix);
  });
});

// ---------------------------------------------------------------------------
// computeGlobalPowerDeficit — 1.0 schema (template-based)
// ---------------------------------------------------------------------------

describe("computeGlobalPowerDeficit", () => {
  it("returns zero totals and hasDeficit=false when no power buildings exist", () => {
    const world = makeWorld([]);
    const result = computeGlobalPowerDeficit(world);
    expect(result.totalOutput).toBe(0);
    expect(result.totalInput).toBe(0);
    expect(result.hasDeficit).toBe(false);
  });

  it("detects no deficit when output >= input (WaterWheel 80hp vs LumberMill 50hp)", () => {
    const world = makeWorld([
      makeEntity("d1", "WaterWheel.Folktails", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
      makeEntity("d2", "LumberMill.Folktails", {
        BlockObject: { Coordinates: { X: 1, Y: 0, Z: 0 } },
        Manufactory: { CurrentRecipe: "Plank", ProductionProgress: 0.0 },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
    ]);
    const result = computeGlobalPowerDeficit(world);
    expect(result.totalOutput).toBe(80);   // WaterWheel = 80hp
    expect(result.totalInput).toBe(50);    // LumberMill = 50hp
    expect(result.hasDeficit).toBe(false);
  });

  it("detects deficit when output < input (WaterWheel 80hp vs Smelter 200hp)", () => {
    const world = makeWorld([
      makeEntity("d3", "WaterWheel.Folktails", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
      makeEntity("d4", "Smelter.Folktails", {
        BlockObject: { Coordinates: { X: 1, Y: 0, Z: 0 } },
        Manufactory: { CurrentRecipe: "MetalParts", ProductionProgress: 0.0 },
        "Inventory:ConstructionSite": { Storage: { Goods: [] } },
      }),
    ]);
    const result = computeGlobalPowerDeficit(world);
    expect(result.totalOutput).toBe(80);   // WaterWheel = 80hp
    expect(result.totalInput).toBe(200);   // Smelter = 200hp
    expect(result.deficit).toBe(120);      // 200 - 80
    expect(result.hasDeficit).toBe(true);
  });
});
