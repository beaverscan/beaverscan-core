import { describe, it, expect, beforeAll } from "vitest";
import {
  getPopulation,
  getColonyCycle,
  getColonyDay,
  getMapSize,
  countFinishedBuildings,
  getHeights,
  getMapName,
  getFactionId,
} from "@/lib/timberborn/world/summary";
import { parseTimber } from "@/lib/timberborn/parser";
import type { WorldFile } from "@/lib/timberborn/types";
import { readFileSync } from "fs";
import { join } from "path";

// ---------------------------------------------------------------------------
// Test factory: build a minimal WorldFile for targeted tests.
// Avoids dependency on buildFakeTimberBuffer so these tests remain pure unit
// tests with no ZIP overhead.
// ---------------------------------------------------------------------------

function makeWorld(
  singletons: Record<string, unknown> = {},
  entities: WorldFile["Entities"] = []
): WorldFile {
  return {
    GameVersion: "1.0.13.1",
    Singletons: singletons as WorldFile["Singletons"],
    Entities: entities,
  };
}

// ---------------------------------------------------------------------------
// getPopulation — 1.0 schema: entity counting, no PopulationService
// ---------------------------------------------------------------------------

describe("getPopulation", () => {
  it("counts alive BeaverAdult entities as adults", () => {
    const world = makeWorld(
      {},
      [
        { Id: "e1", Template: "BeaverAdult", Components: { Character: { Alive: true } } },
        { Id: "e2", Template: "BeaverAdult", Components: { Character: { Alive: true } } },
      ]
    );
    const result = getPopulation(world);
    expect(result).not.toBeNull();
    expect(result!.adults).toBe(2);
    expect(result!.children).toBe(0);
    expect(result!.bots).toBe(0);
    expect(result!.total).toBe(2);
  });

  it("counts alive BeaverChild entities as children", () => {
    const world = makeWorld(
      {},
      [
        { Id: "e1", Template: "BeaverChild", Components: { Character: { Alive: true } } },
      ]
    );
    const result = getPopulation(world);
    expect(result).not.toBeNull();
    expect(result!.children).toBe(1);
    expect(result!.adults).toBe(0);
  });

  it("counts alive Bot.Folktails entities as bots", () => {
    const world = makeWorld(
      {},
      [
        { Id: "b1", Template: "Bot.Folktails", Components: { Character: { Alive: true } } },
        { Id: "b2", Template: "Bot.Folktails", Components: { Character: { Alive: true } } },
      ]
    );
    const result = getPopulation(world);
    expect(result!.bots).toBe(2);
    expect(result!.adults).toBe(0);
  });

  it("excludes dead beavers (Character.Alive === false)", () => {
    const world = makeWorld(
      {},
      [
        { Id: "e1", Template: "BeaverAdult", Components: { Character: { Alive: false } } },
        { Id: "e2", Template: "BeaverAdult", Components: { Character: { Alive: true } } },
      ]
    );
    const result = getPopulation(world);
    expect(result!.adults).toBe(1); // only the alive one
  });

  it("counts entities with absent Character component as alive (tolerant)", () => {
    const world = makeWorld(
      {},
      [
        { Id: "e1", Template: "BeaverAdult", Components: {} },
      ]
    );
    const result = getPopulation(world);
    expect(result!.adults).toBe(1);
  });

  it("sums adults + children + bots into total correctly", () => {
    const world = makeWorld(
      {},
      [
        { Id: "a1", Template: "BeaverAdult", Components: { Character: { Alive: true } } },
        { Id: "c1", Template: "BeaverChild", Components: { Character: { Alive: true } } },
        { Id: "b1", Template: "Bot.Folktails", Components: { Character: { Alive: true } } },
      ]
    );
    const result = getPopulation(world);
    expect(result!.adults).toBe(1);
    expect(result!.children).toBe(1);
    expect(result!.bots).toBe(1);
    expect(result!.total).toBe(3);
  });

  it("returns null when entities array is empty", () => {
    const world = makeWorld({}, []);
    expect(getPopulation(world)).toBeNull();
  });

  it("returns null when entities are present but none are beavers or bots", () => {
    const world = makeWorld(
      {},
      [
        { Id: "e1", Template: "Lodge", Components: {} },
        { Id: "e2", Template: "WaterPump.Folktails", Components: {} },
      ]
    );
    expect(getPopulation(world)).toBeNull();
  });

  it("returns null when all matching entities are dead", () => {
    const world = makeWorld(
      {},
      [
        { Id: "e1", Template: "BeaverAdult", Components: { Character: { Alive: false } } },
      ]
    );
    expect(getPopulation(world)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getColonyCycle — reads GameCycleService.{Cycle, CycleDay}
// ---------------------------------------------------------------------------

describe("getColonyCycle", () => {
  it("returns {cycle, cycleDay} from GameCycleService singleton", () => {
    const world = makeWorld({ GameCycleService: { Cycle: 26, CycleDay: 6 } });
    const result = getColonyCycle(world);
    expect(result).not.toBeNull();
    expect(result!.cycle).toBe(26);
    expect(result!.cycleDay).toBe(6);
  });

  it("returns null when GameCycleService singleton is absent", () => {
    const world = makeWorld({});
    expect(getColonyCycle(world)).toBeNull();
  });

  it("returns null when Cycle is not a number", () => {
    const world = makeWorld({ GameCycleService: { Cycle: "twenty-six", CycleDay: 1 } });
    expect(getColonyCycle(world)).toBeNull();
  });

  it("returns null when CycleDay is not a number", () => {
    const world = makeWorld({ GameCycleService: { Cycle: 26, CycleDay: "one" } });
    expect(getColonyCycle(world)).toBeNull();
  });

  it("returns null when GameCycleService is not a plain object", () => {
    const world = makeWorld({ GameCycleService: null });
    expect(getColonyCycle(world)).toBeNull();
  });

  it("handles cycle=1 cycleDay=1 (colony just started)", () => {
    const world = makeWorld({ GameCycleService: { Cycle: 1, CycleDay: 1 } });
    const result = getColonyCycle(world);
    expect(result!.cycle).toBe(1);
    expect(result!.cycleDay).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// getColonyDay — reads DayNightCycle.DayNumber (absolute monotonic counter)
// ---------------------------------------------------------------------------

describe("getColonyDay", () => {
  it("returns the DayNumber from DayNightCycle singleton", () => {
    const world = makeWorld({ DayNightCycle: { DayNumber: 510 } });
    expect(getColonyDay(world)).toBe(510);
  });

  it("respects value 0 (colony just started)", () => {
    const world = makeWorld({ DayNightCycle: { DayNumber: 0 } });
    expect(getColonyDay(world)).toBe(0);
  });

  it("returns null when DayNightCycle singleton is absent", () => {
    const world = makeWorld({});
    expect(getColonyDay(world)).toBeNull();
  });

  it("returns null when DayNumber is not a number", () => {
    const world = makeWorld({ DayNightCycle: { DayNumber: "forty-two" } });
    expect(getColonyDay(world)).toBeNull();
  });

  it("returns null when DayNightCycle is not a plain object", () => {
    const world = makeWorld({ DayNightCycle: null });
    expect(getColonyDay(world)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getMapSize — reads MapSize.Size.{X,Y} (1.0 nested schema)
// ---------------------------------------------------------------------------

describe("getMapSize", () => {
  it("returns {x, y} from MapSize.Size (1.0 nested schema)", () => {
    const world = makeWorld({ MapSize: { Size: { X: 256, Y: 256 } } });
    const result = getMapSize(world);
    expect(result).not.toBeNull();
    expect(result!.x).toBe(256);
    expect(result!.y).toBe(256);
  });

  it("returns {x, y} from flat MapSize.{X,Y} (pre-1.0 fallback)", () => {
    const world = makeWorld({ MapSize: { X: 64, Y: 64 } });
    const result = getMapSize(world);
    expect(result).not.toBeNull();
    expect(result!.x).toBe(64);
    expect(result!.y).toBe(64);
  });

  it("prefers nested Size over flat when both are present", () => {
    // Nested Size should win
    const world = makeWorld({ MapSize: { Size: { X: 128, Y: 128 }, X: 64, Y: 64 } });
    const result = getMapSize(world);
    expect(result!.x).toBe(128);
    expect(result!.y).toBe(128);
  });

  it("returns null when Size.X is missing", () => {
    const world = makeWorld({ MapSize: { Size: { Y: 64 } } });
    expect(getMapSize(world)).toBeNull();
  });

  it("returns null when Size.Y is missing", () => {
    const world = makeWorld({ MapSize: { Size: { X: 64 } } });
    expect(getMapSize(world)).toBeNull();
  });

  it("returns null when Size values are strings instead of numbers", () => {
    const world = makeWorld({ MapSize: { Size: { X: "64", Y: "64" } } });
    expect(getMapSize(world)).toBeNull();
  });

  it("returns null when MapSize singleton is absent", () => {
    const world = makeWorld({});
    expect(getMapSize(world)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// countFinishedBuildings — 1.0 schema: exclusion-based (no Buildable.IsFinished)
// ---------------------------------------------------------------------------

describe("countFinishedBuildings", () => {
  it("counts entities with BlockObject and no exclusion components as finished", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "b1",
          Template: "Lodge",
          Components: { BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } } },
        },
        {
          Id: "b2",
          Template: "WaterPump.Folktails",
          Components: { BlockObject: { Coordinates: { X: 1, Y: 0, Z: 0 } } },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(2);
  });

  it("excludes entities under construction (has ConstructionSite)", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "b1",
          Template: "Lodge",
          Components: {
            BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
            ConstructionSite: {},
          },
        },
        {
          Id: "b2",
          Template: "WaterPump.Folktails",
          Components: { BlockObject: { Coordinates: { X: 1, Y: 0, Z: 0 } } },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(1);
  });

  it("INCLUDES finished buildings that still carry Inventory:ConstructionSite (post-build leftover)", () => {
    // In Timberborn 1.0, "Inventory:ConstructionSite" persists on many finished
    // buildings as leftover construction-material inventory (~35% of built
    // blocks in late-game saves). Only the bare "ConstructionSite" component
    // is the genuine under-construction marker. Verified against fixture
    // oasis-256-late-day510: 18/18 WaterPump.Folktails are functional but all
    // retain Inventory:ConstructionSite.
    const world = makeWorld(
      {},
      [
        {
          Id: "b1",
          Template: "Lodge",
          Components: {
            BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
            "Inventory:ConstructionSite": {},
          },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(1);
  });

  it("excludes natural resources (has Growable)", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "tree-1",
          Template: "Pine",
          Components: {
            BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
            Growable: {},
          },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(0);
  });

  it("excludes living natural resources (has LivingNaturalResource)", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "res-1",
          Template: "Oak",
          Components: {
            BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
            LivingNaturalResource: {},
          },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(0);
  });

  it("excludes living water natural resources (has LivingWaterNaturalResource)", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "water-1",
          Template: "SomeWaterPlant",
          Components: {
            BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
            LivingWaterNaturalResource: {},
          },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(0);
  });

  it("excludes entities without BlockObject (beavers, bots, etc.)", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "e1",
          Template: "BeaverAdult",
          Components: { Character: { Alive: true } },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(0);
  });

  it("counts Path as a finished building (Path has BlockObject, no exclusion flags)", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "path-1",
          Template: "Path",
          Components: { BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } } },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(1);
  });

  it("returns 0 when Entities array is empty", () => {
    const world = makeWorld({}, []);
    expect(countFinishedBuildings(world)).toBe(0);
  });

  it("handles a mix of finished, under-construction, and natural resources", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "b1",
          Template: "Lodge",
          Components: { BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } } },
        },
        {
          Id: "b2",
          Template: "Lodge",
          Components: {
            BlockObject: { Coordinates: { X: 1, Y: 0, Z: 0 } },
            ConstructionSite: {},
          },
        },
        {
          Id: "tree-1",
          Template: "Pine",
          Components: {
            BlockObject: { Coordinates: { X: 2, Y: 0, Z: 0 } },
            Growable: {},
          },
        },
        {
          Id: "beaver-1",
          Template: "BeaverAdult",
          Components: { Character: { Alive: true } },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(1); // only b1
  });
});

// ---------------------------------------------------------------------------
// getHeights — deprecated for 1.0; returns null when only Voxels present
// ---------------------------------------------------------------------------

describe("getHeights", () => {
  it("returns null for a 1.0 save where Voxels.Array is not a string", () => {
    // Voxels must have an Array string key; non-string → null.
    const world = makeWorld({ TerrainMap: { Voxels: [[1, 2], [3, 4]] } });
    expect(getHeights(world)).toBeNull();
  });

  it("derives heightmap from 1.0 Voxels.Array — 2x2 map, MAX_HEIGHT 2", () => {
    // 2x2 map (MapSize.Size.X=2, Y=2), MAX_HEIGHT=2
    // Voxels string length = 2*2*2 = 8 tokens
    // Layout: voxel(x,y,z) = tokens[z * W * H + y * W + x]
    // z=0 layer (bottom): tokens[0..3]
    // z=1 layer (top):    tokens[4..7]
    // Heights expected (row-major y*W+x):
    //   (0,0): tokens[4]=1 → height=2; tokens[0]=0
    //   (1,0): tokens[5]=0 → check z=0: tokens[1]=1 → height=1
    //   (0,1): tokens[6]=0 → check z=0: tokens[2]=1 → height=1
    //   (1,1): tokens[7]=0; tokens[3]=0 → height=0
    const voxelString = "0 1 1 0  1 0 0 0"; // z=0: (0,0)=0,(1,0)=1,(0,1)=1,(1,1)=0; z=1: (0,0)=1,(1,0)=0,(0,1)=0,(1,1)=0
    const world = makeWorld({
      MapSize: { Size: { X: 2, Y: 2 } },
      TerrainMap: { Voxels: { Array: voxelString } },
    });
    const heights = getHeights(world);
    expect(heights).not.toBeNull();
    expect(heights).toHaveLength(4);
    expect(heights![0]).toBe(2); // (0,0) → z=1 is 1
    expect(heights![1]).toBe(1); // (1,0) → z=1 is 0, z=0 is 1
    expect(heights![2]).toBe(1); // (0,1) → z=1 is 0, z=0 is 1
    expect(heights![3]).toBe(0); // (1,1) → all 0
  });

  it("returns null when Voxels.Array token count is not divisible by W*H", () => {
    // 2x2 map but only 7 tokens (should be 8+) → dimension mismatch
    const world = makeWorld({
      MapSize: { Size: { X: 2, Y: 2 } },
      TerrainMap: { Voxels: { Array: "1 0 1 0 1 0 1" } },
    });
    expect(getHeights(world)).toBeNull();
  });

  it("returns null when Voxels.Array is empty string", () => {
    const world = makeWorld({
      MapSize: { Size: { X: 2, Y: 2 } },
      TerrainMap: { Voxels: { Array: "" } },
    });
    expect(getHeights(world)).toBeNull();
  });

  it("returns a number array directly from TerrainMap.Heights when already an array (pre-1.0 compat)", () => {
    const world = makeWorld({ TerrainMap: { Heights: [1, 2, 3, 4] } });
    expect(getHeights(world)).toEqual([1, 2, 3, 4]);
  });

  it("parses a space-separated string into a number array (pre-1.0 compat)", () => {
    const world = makeWorld({ TerrainMap: { Heights: "1 2 3 4" } });
    expect(getHeights(world)).toEqual([1, 2, 3, 4]);
  });

  it("handles the historical { Array: string } format (charperbonaroo v20210917)", () => {
    const world = makeWorld({
      TerrainMap: { Heights: { Array: "1 2 3" } },
    });
    expect(getHeights(world)).toEqual([1, 2, 3]);
  });

  it("handles the historical { Array: number[] } format", () => {
    const world = makeWorld({
      TerrainMap: { Heights: { Array: [1, 2, 3] } },
    });
    expect(getHeights(world)).toEqual([1, 2, 3]);
  });

  it("returns null when TerrainMap singleton is absent", () => {
    const world = makeWorld({});
    expect(getHeights(world)).toBeNull();
  });

  it("returns null when Heights is a string with no valid numbers", () => {
    const world = makeWorld({ TerrainMap: { Heights: "abc def" } });
    expect(getHeights(world)).toBeNull();
  });

  it("filters non-numbers from a mixed array", () => {
    const world = makeWorld({
      TerrainMap: { Heights: [1, "two", 3, null, 4] },
    });
    expect(getHeights(world)).toEqual([1, 3, 4]);
  });

  it("returns null when Heights array contains only non-numeric values", () => {
    const world = makeWorld({
      TerrainMap: { Heights: ["a", "b", null] },
    });
    expect(getHeights(world)).toBeNull();
  });

  it("returns null when TerrainMap is an empty object", () => {
    const world = makeWorld({ TerrainMap: {} });
    expect(getHeights(world)).toBeNull();
  });

  it("returns null when Heights is an unrecognized type (boolean)", () => {
    const world = makeWorld({ TerrainMap: { Heights: true } });
    expect(getHeights(world)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getMapName — reads MapNameService.Name
// ---------------------------------------------------------------------------

describe("getMapName", () => {
  it("returns the map name from MapNameService.Name", () => {
    const world = makeWorld({ MapNameService: { Name: "Oasis" } });
    expect(getMapName(world)).toBe("Oasis");
  });

  it("returns null when MapNameService singleton is absent", () => {
    const world = makeWorld({});
    expect(getMapName(world)).toBeNull();
  });

  it("returns null when Name is not a string", () => {
    const world = makeWorld({ MapNameService: { Name: 42 } });
    expect(getMapName(world)).toBeNull();
  });

  it("returns null when Name is an empty string", () => {
    const world = makeWorld({ MapNameService: { Name: "" } });
    expect(getMapName(world)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getFactionId — reads FactionService.Id
// ---------------------------------------------------------------------------

describe("getFactionId", () => {
  it("returns 'Folktails' for Folktails saves", () => {
    const world = makeWorld({ FactionService: { Id: "Folktails" } });
    expect(getFactionId(world)).toBe("Folktails");
  });

  it("returns 'IronTeeth' for Iron Teeth saves", () => {
    const world = makeWorld({ FactionService: { Id: "IronTeeth" } });
    expect(getFactionId(world)).toBe("IronTeeth");
  });

  it("returns null when FactionService singleton is absent", () => {
    const world = makeWorld({});
    expect(getFactionId(world)).toBeNull();
  });

  it("returns null when Id is not a string", () => {
    const world = makeWorld({ FactionService: { Id: null } });
    expect(getFactionId(world)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getHeights — integration test against real 1.0 fixture (256x256, Day 510)
// ---------------------------------------------------------------------------

describe("getHeights (real fixture: oasis-256-late-day510)", () => {
  const FIXTURE_PATH = join(
    import.meta.dirname,
    "../fixtures/saves/oasis-256-late-day510.timber"
  );

  let fixtureWorld: WorldFile;

  beforeAll(() => {
    const bytes = readFileSync(FIXTURE_PATH);
    const result = parseTimber(new Uint8Array(bytes));
    if (!result.ok) {
      throw new Error(`parseTimber failed: ${JSON.stringify(result.error)}`);
    }
    fixtureWorld = result.value.world;
  });

  it("returns an array of length 65536 (256 * 256) for a 256x256 map", () => {
    const heights = getHeights(fixtureWorld);
    expect(heights).not.toBeNull();
    expect(heights!.length).toBe(256 * 256);
  });

  it("has a maximum height greater than 0 (the map has terrain)", () => {
    const heights = getHeights(fixtureWorld);
    expect(heights).not.toBeNull();
    const maxHeight = Math.max(...heights!);
    expect(maxHeight).toBeGreaterThan(0);
  });

  it("has all heights as non-negative integers", () => {
    const heights = getHeights(fixtureWorld);
    expect(heights).not.toBeNull();
    for (const h of heights!) {
      expect(h).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(h)).toBe(true);
    }
  });
});
