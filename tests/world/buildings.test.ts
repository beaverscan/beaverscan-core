import { describe, it, expect } from "vitest";
import { getFinishedBuildingPoints } from "@/lib/timberborn/world/buildings";
import type { WorldFile } from "@/lib/timberborn/types";

// ---------------------------------------------------------------------------
// Test factory
// ---------------------------------------------------------------------------

function makeWorld(
  entities: WorldFile["Entities"] = []
): WorldFile {
  return {
    GameVersion: "1.0.13.1",
    Singletons: {} as WorldFile["Singletons"],
    Entities: entities,
  };
}

// ---------------------------------------------------------------------------
// getFinishedBuildingPoints
// ---------------------------------------------------------------------------

describe("getFinishedBuildingPoints", () => {
  it("returns a BuildingPoint for a finished entity with BlockObject.Coordinates", () => {
    const world = makeWorld([
      {
        Id: "entity-1",
        TemplateName: "Lodge",
        Components: {
          Buildable: { IsFinished: true },
          BlockObject: { Coordinates: { X: 10, Y: 5, Z: 1 } },
        },
      },
    ]);
    const points = getFinishedBuildingPoints(world);
    expect(points).toHaveLength(1);
    expect(points[0].entityId).toBe("entity-1");
    expect(points[0].templateName).toBe("Lodge");
    expect(points[0].x).toBe(10);
    expect(points[0].y).toBe(5);
    expect(points[0].z).toBe(1);
  });

  it("falls back to CoordinateBlock when BlockObject is absent", () => {
    const world = makeWorld([
      {
        Id: "entity-2",
        TemplateName: "WaterPump",
        Components: {
          Buildable: { IsFinished: true },
          CoordinateBlock: { Coordinates: { X: 3, Y: 7, Z: 0 } },
        },
      },
    ]);
    const points = getFinishedBuildingPoints(world);
    expect(points).toHaveLength(1);
    expect(points[0].x).toBe(3);
    expect(points[0].y).toBe(7);
  });

  it("falls back to PositionableBlock when BlockObject and CoordinateBlock are absent", () => {
    const world = makeWorld([
      {
        Id: "entity-3",
        TemplateName: "Lodge",
        Components: {
          Buildable: { IsFinished: true },
          PositionableBlock: { Coordinates: { X: 1, Y: 2, Z: 3 } },
        },
      },
    ]);
    const points = getFinishedBuildingPoints(world);
    expect(points).toHaveLength(1);
    expect(points[0].z).toBe(3);
  });

  it("excludes entities where Buildable.IsFinished is false", () => {
    const world = makeWorld([
      {
        Id: "scaffold-1",
        TemplateName: "Lodge",
        Components: {
          Buildable: { IsFinished: false },
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        },
      },
    ]);
    expect(getFinishedBuildingPoints(world)).toHaveLength(0);
  });

  it("excludes finished entities that have no resolvable coordinates", () => {
    // Entity is finished but has no BlockObject / CoordinateBlock / PositionableBlock.
    const world = makeWorld([
      {
        Id: "entity-no-coords",
        TemplateName: "Lodge",
        Components: {
          Buildable: { IsFinished: true },
          // No coordinate component at all
        },
      },
    ]);
    expect(getFinishedBuildingPoints(world)).toHaveLength(0);
  });

  it("sets category to null for a template not in the catalog", () => {
    const world = makeWorld([
      {
        Id: "mod-bld-1",
        TemplateName: "ModdedUnknownBuilding",
        Components: {
          Buildable: { IsFinished: true },
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        },
      },
    ]);
    const points = getFinishedBuildingPoints(world);
    expect(points).toHaveLength(1);
    expect(points[0].category).toBeNull();
  });

  it("sets the correct category for a known template", () => {
    // "Lodge" is in the catalog with category "housing"
    const world = makeWorld([
      {
        Id: "lodge-1",
        TemplateName: "Lodge",
        Components: {
          Buildable: { IsFinished: true },
          BlockObject: { Coordinates: { X: 2, Y: 3, Z: 0 } },
        },
      },
    ]);
    const points = getFinishedBuildingPoints(world);
    expect(points).toHaveLength(1);
    expect(points[0].category).toBe("housing");
  });

  it("returns empty array when Entities is empty", () => {
    const world = makeWorld([]);
    expect(getFinishedBuildingPoints(world)).toHaveLength(0);
  });

  it("handles multiple finished buildings with mixed coordinate sources", () => {
    const world = makeWorld([
      {
        Id: "bld-1",
        TemplateName: "Lodge",
        Components: {
          Buildable: { IsFinished: true },
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        },
      },
      {
        Id: "bld-2",
        TemplateName: "WaterPump",
        Components: {
          Buildable: { IsFinished: true },
          CoordinateBlock: { Coordinates: { X: 1, Y: 1, Z: 0 } },
        },
      },
      {
        Id: "bld-3",
        TemplateName: "Scaffold",
        Components: {
          // No Buildable — should be excluded
          BlockObject: { Coordinates: { X: 2, Y: 2, Z: 0 } },
        },
      },
      {
        Id: "bld-4",
        TemplateName: "Bakery",
        Components: {
          Buildable: { IsFinished: false },
          BlockObject: { Coordinates: { X: 3, Y: 3, Z: 0 } },
        },
      },
    ]);
    // Only bld-1 and bld-2 are finished with coordinates
    const points = getFinishedBuildingPoints(world);
    expect(points).toHaveLength(2);
    const ids = points.map((p) => p.entityId);
    expect(ids).toContain("bld-1");
    expect(ids).toContain("bld-2");
  });
});
