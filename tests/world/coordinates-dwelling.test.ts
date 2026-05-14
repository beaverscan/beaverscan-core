// Tests for world/coordinates.ts and world/dwelling.ts helpers.
// Pure domain tests — no React, no DOM. Node environment only.

import { describe, it, expect } from "vitest";
import { getCoordinates, areAdjacent6 } from "@/lib/timberborn/world/coordinates";
import { getDwellingPoints } from "@/lib/timberborn/world/dwelling";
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
// getCoordinates
// ---------------------------------------------------------------------------

describe("getCoordinates", () => {
  it("reads coordinates from BlockObject.Coordinates (primary path)", () => {
    const entity = makeEntity("e1", "Lodge", {
      BlockObject: { Coordinates: { X: 3, Y: 7, Z: 1 } },
    });
    const result = getCoordinates(entity);
    expect(result).not.toBeNull();
    expect(result!.X).toBe(3);
    expect(result!.Y).toBe(7);
    expect(result!.Z).toBe(1);
  });

  it("falls back to CoordinateBlock.Coordinates when BlockObject is absent", () => {
    const entity = makeEntity("e2", "WaterWheel", {
      CoordinateBlock: { Coordinates: { X: 10, Y: 2, Z: 0 } },
    });
    const result = getCoordinates(entity);
    expect(result).not.toBeNull();
    expect(result!.X).toBe(10);
    expect(result!.Y).toBe(2);
  });

  it("falls back to PositionableBlock.Coordinates as third option", () => {
    const entity = makeEntity("e3", "Flag", {
      PositionableBlock: { Coordinates: { X: 1, Y: 1, Z: 5 } },
    });
    const result = getCoordinates(entity);
    expect(result).not.toBeNull();
    expect(result!.Z).toBe(5);
  });

  it("returns null when no coordinate component is present", () => {
    const entity = makeEntity("e4", "Beaver", {
      SomeOtherComponent: { Data: "hello" },
    });
    expect(getCoordinates(entity)).toBeNull();
  });

  it("returns null when Coordinates field has non-numeric values", () => {
    const entity = makeEntity("e5", "Lodge", {
      BlockObject: { Coordinates: { X: "east", Y: 0, Z: 0 } },
    });
    expect(getCoordinates(entity)).toBeNull();
  });

  it("returns null when Components is missing entirely (empty object)", () => {
    const entity = makeEntity("e6", "Lodge", {});
    expect(getCoordinates(entity)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// areAdjacent6
// ---------------------------------------------------------------------------

describe("areAdjacent6", () => {
  const origin = { X: 5, Y: 5, Z: 5 };

  it("returns true for neighbor on X+1 axis", () => {
    expect(areAdjacent6(origin, { X: 6, Y: 5, Z: 5 })).toBe(true);
  });

  it("returns true for neighbor on X-1 axis", () => {
    expect(areAdjacent6(origin, { X: 4, Y: 5, Z: 5 })).toBe(true);
  });

  it("returns true for neighbor on Y+1 axis", () => {
    expect(areAdjacent6(origin, { X: 5, Y: 6, Z: 5 })).toBe(true);
  });

  it("returns true for neighbor on Y-1 axis", () => {
    expect(areAdjacent6(origin, { X: 5, Y: 4, Z: 5 })).toBe(true);
  });

  it("returns true for neighbor on Z+1 axis", () => {
    expect(areAdjacent6(origin, { X: 5, Y: 5, Z: 6 })).toBe(true);
  });

  it("returns true for neighbor on Z-1 axis", () => {
    expect(areAdjacent6(origin, { X: 5, Y: 5, Z: 4 })).toBe(true);
  });

  it("returns false for same point (distance=0)", () => {
    expect(areAdjacent6(origin, origin)).toBe(false);
  });

  it("returns false for diagonal neighbor (X+1, Y+1)", () => {
    expect(areAdjacent6(origin, { X: 6, Y: 6, Z: 5 })).toBe(false);
  });

  it("returns false for distance 2 on one axis", () => {
    expect(areAdjacent6(origin, { X: 7, Y: 5, Z: 5 })).toBe(false);
  });

  it("returns false for 3D diagonal (X+1, Y+1, Z+1)", () => {
    expect(areAdjacent6(origin, { X: 6, Y: 6, Z: 6 })).toBe(false);
  });

  it("is symmetric (a adjacent b implies b adjacent a)", () => {
    const a = { X: 0, Y: 0, Z: 0 };
    const b = { X: 1, Y: 0, Z: 0 };
    expect(areAdjacent6(a, b)).toBe(areAdjacent6(b, a));
  });

  it("returns false for Z-only diagonal (X+1, Z+1 — two axes differ)", () => {
    // Manhattan distance = 2 — not 6-adjacent
    expect(areAdjacent6(origin, { X: 6, Y: 5, Z: 6 })).toBe(false);
  });

  it("returns false for X+1, Z+1 diagonal (two axes change simultaneously)", () => {
    expect(areAdjacent6(origin, { X: 6, Y: 5, Z: 6 })).toBe(false);
  });

  it("returns false when only Z differs by 2 (distance=2 on single axis)", () => {
    expect(areAdjacent6(origin, { X: 5, Y: 5, Z: 7 })).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// getDwellingPoints
// ---------------------------------------------------------------------------

describe("getDwellingPoints", () => {
  it("returns empty array when Entities is empty", () => {
    const world = makeWorld([]);
    expect(getDwellingPoints(world)).toHaveLength(0);
  });

  it("returns a dwelling point for entity with sleepers > 0 and valid coords", () => {
    const world = makeWorld([
      makeEntity("lodge-1", "Lodge", {
        Dwelling: { NumberOfSleepers: 2 },
        BlockObject: { Coordinates: { X: 3, Y: 4, Z: 0 } },
      }),
    ]);
    const points = getDwellingPoints(world);
    expect(points).toHaveLength(1);
    expect(points[0].entityId).toBe("lodge-1");
    expect(points[0].templateName).toBe("Lodge");
    expect(points[0].sleepers).toBe(2);
    expect(points[0].coords).toEqual({ X: 3, Y: 4, Z: 0 });
  });

  it("skips entity with NumberOfSleepers === 0 (empty housing)", () => {
    const world = makeWorld([
      makeEntity("lodge-empty", "Lodge", {
        Dwelling: { NumberOfSleepers: 0 },
        BlockObject: { Coordinates: { X: 1, Y: 1, Z: 0 } },
      }),
    ]);
    expect(getDwellingPoints(world)).toHaveLength(0);
  });

  it("skips entity missing the Dwelling component", () => {
    const world = makeWorld([
      makeEntity("building-1", "Bakery", {
        Buildable: { IsFinished: true },
        BlockObject: { Coordinates: { X: 5, Y: 5, Z: 0 } },
      }),
    ]);
    expect(getDwellingPoints(world)).toHaveLength(0);
  });

  it("skips entity with valid Dwelling but unresolvable coordinates", () => {
    const world = makeWorld([
      makeEntity("lodge-nocoords", "Lodge", {
        Dwelling: { NumberOfSleepers: 3 },
        // No coordinate component at all
      }),
    ]);
    expect(getDwellingPoints(world)).toHaveLength(0);
  });

  it("handles multiple entities — returns only occupied dwellings with coords", () => {
    const world = makeWorld([
      makeEntity("lodge-1", "Lodge", {
        Dwelling: { NumberOfSleepers: 4 },
        BlockObject: { Coordinates: { X: 2, Y: 2, Z: 0 } },
      }),
      makeEntity("lodge-2", "Lodge", {
        Dwelling: { NumberOfSleepers: 0 }, // empty — skipped
        BlockObject: { Coordinates: { X: 3, Y: 2, Z: 0 } },
      }),
      makeEntity("bakery-1", "Bakery", {
        // No Dwelling — skipped
        BlockObject: { Coordinates: { X: 4, Y: 2, Z: 0 } },
      }),
      makeEntity("lodge-3", "Lodge", {
        Dwelling: { NumberOfSleepers: 1 },
        CoordinateBlock: { Coordinates: { X: 5, Y: 2, Z: 0 } }, // fallback coord
      }),
    ]);
    const points = getDwellingPoints(world);
    expect(points).toHaveLength(2);
    expect(points.map((p) => p.entityId)).toEqual(["lodge-1", "lodge-3"]);
    expect(points[0].sleepers).toBe(4);
    expect(points[1].sleepers).toBe(1);
    expect(points[1].coords.X).toBe(5);
  });

  it("is tolerant when Components is an empty object", () => {
    const world = makeWorld([
      makeEntity("weird-1", "UnknownTemplate", {}),
    ]);
    expect(getDwellingPoints(world)).toHaveLength(0);
  });
});
