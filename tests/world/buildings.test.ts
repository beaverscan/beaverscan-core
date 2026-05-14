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
// getFinishedBuildingPoints — 1.0 schema: exclusion-based finished detection
// ---------------------------------------------------------------------------

describe("getFinishedBuildingPoints", () => {
  it("returns a BuildingPoint for a finished entity with BlockObject.Coordinates", () => {
    // 1.0 schema: finished = has BlockObject, no ConstructionSite
    const world = makeWorld([
      {
        Id: "entity-1",
        Template: "Lodge",
        Components: {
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

  it("falls back to CoordinateBlock for coordinate resolution when BlockObject has no Coordinates", () => {
    // In 1.0, finished buildings need BlockObject to be identified.
    // The CoordinateBlock fallback is used when BlockObject exists but Coordinates is missing/malformed.
    // This test uses BlockObject (required for finished detection) + CoordinateBlock for coord resolution.
    const world = makeWorld([
      {
        Id: "entity-2",
        Template: "WaterPump.Folktails",
        Components: {
          // BlockObject present (required for finished detection) but no Coordinates
          BlockObject: {},
          // CoordinateBlock provides coordinates as fallback
          CoordinateBlock: { Coordinates: { X: 3, Y: 7, Z: 0 } },
        },
      },
    ]);
    const points = getFinishedBuildingPoints(world);
    expect(points).toHaveLength(1);
    expect(points[0].x).toBe(3);
    expect(points[0].y).toBe(7);
  });

  it("falls back to PositionableBlock for coordinate resolution when BlockObject has no Coordinates", () => {
    const world = makeWorld([
      {
        Id: "entity-3",
        Template: "Lodge",
        Components: {
          // BlockObject present (required) but no Coordinates
          BlockObject: {},
          // PositionableBlock provides coordinates as tertiary fallback
          PositionableBlock: { Coordinates: { X: 1, Y: 2, Z: 3 } },
        },
      },
    ]);
    const points = getFinishedBuildingPoints(world);
    expect(points).toHaveLength(1);
    expect(points[0].z).toBe(3);
  });

  it("excludes entities under construction (has ConstructionSite)", () => {
    const world = makeWorld([
      {
        Id: "scaffold-1",
        Template: "Lodge",
        Components: {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
          ConstructionSite: {},
        },
      },
    ]);
    expect(getFinishedBuildingPoints(world)).toHaveLength(0);
  });

  it("INCLUDES finished buildings that still carry Inventory:ConstructionSite (post-build leftover)", () => {
    // In Timberborn 1.0, "Inventory:ConstructionSite" persists on many finished
    // buildings as leftover construction-material inventory (~35% of built
    // blocks in late-game saves). Only the bare "ConstructionSite" component
    // is the genuine under-construction marker. Verified against fixture
    // oasis-256-late-day510: 18/18 WaterPump.Folktails are functional but all
    // retain Inventory:ConstructionSite.
    const world = makeWorld([
      {
        Id: "finished-with-leftover",
        Template: "Lodge",
        Components: {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
          "Inventory:ConstructionSite": {},
        },
      },
    ]);
    expect(getFinishedBuildingPoints(world)).toHaveLength(1);
  });

  it("excludes natural resources (has Growable)", () => {
    const world = makeWorld([
      {
        Id: "tree-1",
        Template: "Pine",
        Components: {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
          Growable: {},
        },
      },
    ]);
    expect(getFinishedBuildingPoints(world)).toHaveLength(0);
  });

  it("excludes living natural resources (has LivingNaturalResource)", () => {
    const world = makeWorld([
      {
        Id: "res-1",
        Template: "Oak",
        Components: {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
          LivingNaturalResource: {},
        },
      },
    ]);
    expect(getFinishedBuildingPoints(world)).toHaveLength(0);
  });

  it("excludes entities that have no resolvable coordinates", () => {
    // Entity has BlockObject but no Coordinates
    const world = makeWorld([
      {
        Id: "entity-no-coords",
        Template: "Lodge",
        Components: {
          BlockObject: { SomethingElse: true },
        },
      },
    ]);
    expect(getFinishedBuildingPoints(world)).toHaveLength(0);
  });

  it("sets category to null for a template not in the catalog", () => {
    const world = makeWorld([
      {
        Id: "mod-bld-1",
        Template: "ModdedUnknownBuilding",
        Components: {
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
        Template: "Lodge",
        Components: {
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

  it("handles multiple entities: finished, under-construction, and natural resources", () => {
    const world = makeWorld([
      {
        Id: "bld-1",
        Template: "Lodge",
        Components: {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        },
      },
      {
        Id: "bld-2",
        Template: "WaterPump.Folktails",
        Components: {
          // BlockObject present (required) + CoordinateBlock for coord resolution
          BlockObject: {},
          CoordinateBlock: { Coordinates: { X: 1, Y: 1, Z: 0 } },
        },
      },
      {
        Id: "bld-3",
        Template: "Lodge",
        Components: {
          // Under construction — excluded
          BlockObject: { Coordinates: { X: 2, Y: 2, Z: 0 } },
          ConstructionSite: {},
        },
      },
      {
        Id: "bld-4",
        Template: "Pine",
        Components: {
          // Natural resource — excluded
          BlockObject: { Coordinates: { X: 3, Y: 3, Z: 0 } },
          Growable: {},
        },
      },
    ]);
    // Only bld-1 and bld-2 are finished buildings with valid coordinates
    const points = getFinishedBuildingPoints(world);
    expect(points).toHaveLength(2);
    const ids = points.map((p) => p.entityId);
    expect(ids).toContain("bld-1");
    expect(ids).toContain("bld-2");
  });
});
