import { describe, it, expect } from "vitest";
import {
  getPopulation,
  getColonyDay,
  getMapSize,
  countFinishedBuildings,
  getHeights,
} from "@/lib/timberborn/world/summary";
import type { WorldFile } from "@/lib/timberborn/types";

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
// getPopulation
// ---------------------------------------------------------------------------

describe("getPopulation", () => {
  it("returns correct values from PopulationService singleton", () => {
    const world = makeWorld({
      PopulationService: { NumberOfAdults: 10, NumberOfChildren: 3, NumberOfBots: 2 },
    });
    const result = getPopulation(world);
    expect(result).not.toBeNull();
    expect(result!.adults).toBe(10);
    expect(result!.children).toBe(3);
    expect(result!.bots).toBe(2);
    expect(result!.total).toBe(15);
  });

  it("sums adults + children + bots correctly into total", () => {
    const world = makeWorld({
      PopulationService: { NumberOfAdults: 7, NumberOfChildren: 1, NumberOfBots: 4 },
    });
    const result = getPopulation(world);
    expect(result!.total).toBe(12);
  });

  it("falls back to entity count when PopulationService is absent", () => {
    const world = makeWorld(
      {},
      [
        { Id: "e1", TemplateName: "BeaverAdult", Components: {} },
        { Id: "e2", TemplateName: "BeaverChild", Components: {} },
        { Id: "e3", TemplateName: "BotSpec", Components: {} },
      ]
    );
    const result = getPopulation(world);
    expect(result).not.toBeNull();
    // 2 Beaver-prefixed → adults; 1 Bot-prefixed → bots
    expect(result!.adults).toBe(2);
    expect(result!.bots).toBe(1);
  });

  it("falls back when PopulationService has non-numeric fields", () => {
    // Singleton present but fields are strings — should fall back to entities.
    const world = makeWorld(
      {
        PopulationService: {
          NumberOfAdults: "ten",
          NumberOfChildren: 0,
          NumberOfBots: 0,
        },
      },
      [{ Id: "e1", TemplateName: "BeaverAdult", Components: {} }]
    );
    const result = getPopulation(world);
    // Falls through to entity heuristic: 1 Beaver entity
    expect(result).not.toBeNull();
    expect(result!.adults).toBe(1);
  });

  it("returns null when entities array is empty and singleton absent", () => {
    const world = makeWorld({}, []);
    expect(getPopulation(world)).toBeNull();
  });

  it("returns null when entities are present but none match Beaver/Bot prefix", () => {
    const world = makeWorld(
      {},
      [
        { Id: "e1", TemplateName: "Lodge", Components: {} },
        { Id: "e2", TemplateName: "WaterPump", Components: {} },
      ]
    );
    expect(getPopulation(world)).toBeNull();
  });

  it("returns null when PopulationService fields are all missing and no entities", () => {
    const world = makeWorld({ PopulationService: {} }, []);
    expect(getPopulation(world)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getColonyDay
// ---------------------------------------------------------------------------

describe("getColonyDay", () => {
  it("returns the DayNumber from DayNightCycle singleton", () => {
    const world = makeWorld({ DayNightCycle: { DayNumber: 42 } });
    expect(getColonyDay(world)).toBe(42);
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
// getMapSize
// ---------------------------------------------------------------------------

describe("getMapSize", () => {
  it("returns {x, y} from MapSize singleton", () => {
    const world = makeWorld({ MapSize: { X: 64, Y: 64 } });
    const result = getMapSize(world);
    expect(result).not.toBeNull();
    expect(result!.x).toBe(64);
    expect(result!.y).toBe(64);
  });

  it("returns null when X is missing", () => {
    const world = makeWorld({ MapSize: { Y: 64 } });
    expect(getMapSize(world)).toBeNull();
  });

  it("returns null when Y is missing", () => {
    const world = makeWorld({ MapSize: { X: 64 } });
    expect(getMapSize(world)).toBeNull();
  });

  it("returns null when both X and Y are strings instead of numbers", () => {
    const world = makeWorld({ MapSize: { X: "64", Y: "64" } });
    expect(getMapSize(world)).toBeNull();
  });

  it("returns null when MapSize singleton is absent", () => {
    const world = makeWorld({});
    expect(getMapSize(world)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// countFinishedBuildings
// ---------------------------------------------------------------------------

describe("countFinishedBuildings", () => {
  it("counts entities with Buildable.IsFinished === true", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "b1",
          TemplateName: "Lodge",
          Components: { Buildable: { IsFinished: true } },
        },
        {
          Id: "b2",
          TemplateName: "WaterPump",
          Components: { Buildable: { IsFinished: true } },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(2);
  });

  it("ignores entities where Buildable.IsFinished is false", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "b1",
          TemplateName: "Lodge",
          Components: { Buildable: { IsFinished: false } },
        },
        {
          Id: "b2",
          TemplateName: "WaterPump",
          Components: { Buildable: { IsFinished: true } },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(1);
  });

  it("ignores entities without a Buildable component", () => {
    const world = makeWorld(
      {},
      [
        {
          Id: "e1",
          TemplateName: "BeaverAdult",
          Components: { SomeOtherComponent: {} },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(0);
  });

  it("returns 0 when Entities array is empty", () => {
    const world = makeWorld({}, []);
    expect(countFinishedBuildings(world)).toBe(0);
  });

  it("returns 0 when Entities is a mixed array with no finished buildings", () => {
    const world = makeWorld(
      {},
      [
        { Id: "e1", TemplateName: "BeaverAdult", Components: {} },
        {
          Id: "b1",
          TemplateName: "Scaffold",
          Components: { Buildable: { IsFinished: false } },
        },
      ]
    );
    expect(countFinishedBuildings(world)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// getHeights
// ---------------------------------------------------------------------------

describe("getHeights", () => {
  it("returns a number array directly from TerrainMap.Heights when already an array", () => {
    const world = makeWorld({ TerrainMap: { Heights: [1, 2, 3, 4] } });
    expect(getHeights(world)).toEqual([1, 2, 3, 4]);
  });

  it("parses a space-separated string into a number array", () => {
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
    // Tolerate arrays that got contaminated with non-numeric values.
    const world = makeWorld({
      TerrainMap: { Heights: [1, "two", 3, null, 4] },
    });
    // Only the numbers should survive.
    expect(getHeights(world)).toEqual([1, 3, 4]);
  });

  it("returns null when Heights array contains only non-numeric values", () => {
    const world = makeWorld({
      TerrainMap: { Heights: ["a", "b", null] },
    });
    expect(getHeights(world)).toBeNull();
  });

  it("returns null when Heights is a completely absent field in TerrainMap", () => {
    const world = makeWorld({ TerrainMap: {} });
    expect(getHeights(world)).toBeNull();
  });

  it("returns null when Heights is an unrecognized type (boolean)", () => {
    const world = makeWorld({ TerrainMap: { Heights: true } });
    expect(getHeights(world)).toBeNull();
  });
});
