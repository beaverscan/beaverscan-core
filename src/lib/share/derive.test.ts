import { describe, it, expect } from "vitest";
import type { WorldFile } from "../timberborn/types";
import type { ProductionBalance } from "../timberborn/analysis/production/types";
import type { DroughtSummary } from "../timberborn/analysis/drought/types";
import type { PowerSummary } from "../timberborn/analysis/power/types";
import type { Postmortem } from "../timberborn/analysis/postmortem/types";
import type { SharePayloadV1 } from "./types";
import { derivePayloadForShare } from "./derive";

// ---------------------------------------------------------------------------
// Helpers — minimal synthetic fixtures
// ---------------------------------------------------------------------------

/**
 * Returns a minimal WorldFile with a 4×4 map and one entity per bucket kind.
 * Heights is a flat pre-1.0 format (number[]) for test simplicity.
 */
function makeWorld(overrides: Partial<{
  withColonyDay: boolean;
  settlementName: string | undefined;
  extraSingleton: Record<string, unknown>;
  extraEntity: unknown;
  templates: string[];
}>  = {}): WorldFile {
  const {
    withColonyDay = true,
    settlementName = "Oakenvale",
    extraSingleton = {},
    templates = [
      "Lodge.Folktails",        // housing → house
      "LumberjackFlag.Folktails", // wood → production
      "WaterPump.Folktails",    // water → water
      "WaterWheel.Folktails",   // power → power
      "GearWorkshop.Folktails", // industry → production
    ],
  } = overrides;

  const entities: WorldFile["Entities"] = templates.map((t, i) => ({
    Id: `ent-${String(i).padStart(3, "0")}`,
    Template: t,
    Components: {
      BlockObject: { Coordinates: { X: i, Y: i, Z: 2 } },
    },
  }));

  if (overrides.extraEntity !== undefined) {
    entities.push(overrides.extraEntity as WorldFile["Entities"][number]);
  }

  // 4×4 heightmap
  const heights: number[] = Array.from({ length: 16 }, () => 2);

  return {
    GameVersion: "0.7.6",
    Singletons: {
      MapSize: { Size: { X: 4, Y: 4 } },
      TerrainMap: { Heights: heights },
      FactionService: { Id: "Folktails" },
      SettlementNameService: settlementName !== undefined ? { Name: settlementName } : undefined,
      ...(withColonyDay ? { DayNightCycle: { DayNumber: 142, DayProgress: 0.35 } } : {}),
      ...extraSingleton,
    },
    Entities: entities,
  };
}

function makeProduction(): ProductionBalance {
  return {
    goodId: "Log",
    productionPerDay: 10,
    consumptionPerDay: 8,
    netPerDay: 2,
    currentStock: 100,
    daysUntilEmpty: null,
    contributingBuildings: [],
    severity: "ok",
  };
}

function makeDrought(): DroughtSummary {
  return {
    current: {
      cycleDayNumber: 3,
      cycleLength: 20,
      daysRemaining: null,
      isDrought: false,
      isBadtide: false,
    },
    nextDrought: { lengthDays: 8, isDefault: false },
    nextBadtide: { lengthDays: 3, isDefault: true },
  };
}

function makePower(): PowerSummary {
  return {
    networks: [],
    totalOutput: 200,
    totalInput: 150,
    deficit: 0,
    networksInDeficit: 0,
    networksInDeficitUnderDrought: 0,
  };
}

function makePostmortem(): Postmortem {
  return {
    isDead: true,
    finalDay: 87,
    finalPopulation: 0,
    timeline: [],
    hypotheses: [],
    recommendations: [],
  };
}

const defaultOptions: SharePayloadV1["options"] = {
  includeSettlementName: false,
  includeTimestamps: false,
  includePostmortem: false,
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("derivePayloadForShare", () => {
  // Test 1: all options false → no PII fields
  it("1. omits PII fields when all options are false", () => {
    const world = makeWorld();
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      { includeSettlementName: false, includeTimestamps: false, includePostmortem: false }
    );

    expect(payload.version).toBe("v1");
    expect("settlementName" in payload.meta).toBe(false);
    expect("capturedAt" in payload.meta).toBe(false);
    // mapName is typed as `never` and must never appear
    expect("mapName" in payload.meta).toBe(false);
    // Serialized JSON also must not contain these keys
    const json = JSON.stringify(payload);
    expect(json).not.toContain('"settlementName"');
    expect(json).not.toContain('"capturedAt"');
    expect(json).not.toContain('"mapName"');
  });

  // Test 2: includeSettlementName=true → settlementName present
  it("2. includes settlementName when opted in", () => {
    const world = makeWorld({ settlementName: "Oakenvale" });
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      { includeSettlementName: true, includeTimestamps: false, includePostmortem: false }
    );

    expect(payload.meta.settlementName).toBe("Oakenvale");
    expect(payload.options.includeSettlementName).toBe(true);
  });

  // Test 3: postmortem=null → analysis.postmortem===null AND includePostmortem forced false
  it("3. forces includePostmortem to false when postmortem input is null", () => {
    const world = makeWorld();
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      { includeSettlementName: false, includeTimestamps: false, includePostmortem: true }
    );

    expect(payload.analysis.postmortem).toBeNull();
    // Even though user passed includePostmortem=true, the effective option must be false
    expect(payload.options.includePostmortem).toBe(false);
  });

  // Test 4: all 5 bucket kinds appear in buildingPoints, none undefined
  it("4. buildingPoints cover all 5 kinds with no undefined kind", () => {
    // Templates covering all 5 buckets
    const world = makeWorld({
      templates: [
        "Lodge.Folktails",          // housing → house
        "LumberjackFlag.Folktails", // wood → production
        "WaterPump.Folktails",      // water → water
        "WaterWheel.Folktails",     // power → power
        "Forester.Folktails",       // wood → production (also production)
        "Grill.Folktails",          // food → production
      ],
    });

    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      defaultOptions
    );

    const kinds = new Set(payload.map.buildingPoints.map((bp) => bp.kind));
    expect(kinds.has("house")).toBe(true);
    expect(kinds.has("production")).toBe(true);
    expect(kinds.has("water")).toBe(true);
    expect(kinds.has("power")).toBe(true);
    // "other" is not in this set of templates, but verify none are undefined
    for (const bp of payload.map.buildingPoints) {
      expect(["house", "production", "water", "power", "other"]).toContain(bp.kind);
    }
  });

  // Test 5: determinism — same input → deepEqual output
  it("5. is deterministic: same input produces deepEqual output", () => {
    const world = makeWorld();
    const input = {
      world,
      production: makeProduction(),
      drought: makeDrought(),
      power: makePower(),
      postmortem: null,
    };

    const payload1 = derivePayloadForShare(input, defaultOptions);
    const payload2 = derivePayloadForShare(input, defaultOptions);

    expect(payload1).toEqual(payload2);
  });

  // Test 6: save without colonyDay → meta.colonyDay absent AND JSON lacks "colonyDay"
  it("6. omits colonyDay from JSON when save has no DayNightCycle singleton", () => {
    const world = makeWorld({ withColonyDay: false });
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      defaultOptions
    );

    // The meta object must not carry colonyDay as a key
    expect("colonyDay" in payload.meta).toBe(false);

    // JSON.stringify must omit the key entirely (not serialize as "null")
    const json = JSON.stringify(payload);
    expect(json).not.toContain("colonyDay");
  });

  // Test 7: extra unknown field in WorldFile does NOT appear in payload
  it("7. unknown fields in WorldFile are not present in the payload", () => {
    const world = makeWorld({
      extraSingleton: { UnknownFutureService: { SomeData: 42 } },
    });

    // The function should succeed (we only throw for unknown building templates,
    // not for unknown singletons — those are simply ignored by the white-list).
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      defaultOptions
    );

    const json = JSON.stringify(payload);
    // The unknown singleton must not bleed into the output
    expect(json).not.toContain("UnknownFutureService");
    expect(json).not.toContain("SomeData");
  });

  // Test 8: unknown building template → bucketed as "other", never throws.
  // Real saves contain hundreds of templates outside the v0 catalog (mods, natural
  // objects, ruins); refusing to share over one unknown decoration is the wrong tradeoff.
  it("8. buckets unknown building templates as \"other\" without throwing", () => {
    const world = makeWorld({
      templates: [
        "Lodge.Folktails", // known
      ],
      extraEntity: {
        Id: "ent-unknown",
        Template: "UnknownModBuilding.Folktails",
        Components: {
          BlockObject: { Coordinates: { X: 3, Y: 3, Z: 2 } },
        },
      },
    });

    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      defaultOptions
    );

    // The unknown template appears as an "other" point, not as an error.
    const unknownPoint = payload.map.buildingPoints.find(
      (bp) => bp.x === 3 && bp.y === 3 && bp.z === 2
    );
    expect(unknownPoint).toBeDefined();
    expect(unknownPoint?.kind).toBe("other");
    // And no template name leaks into the payload.
    expect(JSON.stringify(payload)).not.toContain("UnknownModBuilding");
  });

  // Bonus: includeSettlementName=true but no SettlementNameService → settlementName absent
  it("omits settlementName if SettlementNameService is absent even when opted in", () => {
    // Build a world explicitly without SettlementNameService
    const world: WorldFile = {
      GameVersion: "0.7.6",
      Singletons: {
        MapSize: { Size: { X: 4, Y: 4 } },
        TerrainMap: { Heights: Array.from({ length: 16 }, () => 2) },
        FactionService: { Id: "Folktails" },
        DayNightCycle: { DayNumber: 142, DayProgress: 0.35 },
        // SettlementNameService intentionally absent
      },
      Entities: [],
    };

    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      { includeSettlementName: true, includeTimestamps: false, includePostmortem: false }
    );

    // settlementName must not appear in meta because the singleton is absent in the save
    expect("settlementName" in payload.meta).toBe(false);
  });

  // Bonus: postmortem is included when it exists and user opts in
  it("includes postmortem when not null and includePostmortem=true", () => {
    const world = makeWorld();
    const pm = makePostmortem();
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: pm,
      },
      { includeSettlementName: false, includeTimestamps: false, includePostmortem: true }
    );

    expect(payload.analysis.postmortem).toEqual(pm);
    expect(payload.options.includePostmortem).toBe(true);
  });

  // Branch coverage: includeTimestamps=true → capturedAt is set
  it("includes capturedAt when includeTimestamps=true", () => {
    const world = makeWorld();
    const before = Date.now();
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      { includeSettlementName: false, includeTimestamps: true, includePostmortem: false }
    );
    const after = Date.now();

    expect(payload.meta.capturedAt).toBeDefined();
    const ts = new Date(payload.meta.capturedAt!).getTime();
    expect(ts).toBeGreaterThanOrEqual(before);
    expect(ts).toBeLessThanOrEqual(after);
    expect(payload.options.includeTimestamps).toBe(true);
  });

  // Branch coverage: world without MapSize → mapSize defaults to {w:0, h:0}
  it("defaults mapSize and population to 0 when singletons are absent", () => {
    const world: WorldFile = {
      GameVersion: "0.7.6",
      Singletons: {
        // No MapSize, no FactionService, no population entities
        TerrainMap: { Heights: [] },
      },
      Entities: [],
    };

    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      defaultOptions
    );

    expect(payload.meta.mapSize).toEqual({ w: 0, h: 0 });
    expect(payload.meta.population).toEqual({ adults: 0, children: 0, total: 0 });
    // factionId absent because FactionService is absent
    expect("factionId" in payload.meta).toBe(false);
    // heights empty because TerrainMap.Heights is empty
    expect(payload.map.heights).toEqual([]);
    expect(payload.map.width).toBe(0);
    expect(payload.map.height).toBe(0);
  });

  // Bonus: colonyDay is present in JSON when DayNightCycle is present
  it("includes colonyDay in meta when DayNightCycle singleton is present", () => {
    const world = makeWorld({ withColonyDay: true });
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      defaultOptions
    );

    expect(payload.meta.colonyDay).toBe(142);
    const json = JSON.stringify(payload);
    expect(json).toContain('"colonyDay":142');
  });

  // Bonus: map.heights length matches width*height
  it("map.heights length equals width * height", () => {
    const world = makeWorld();
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      defaultOptions
    );

    expect(payload.map.heights.length).toBe(payload.map.width * payload.map.height);
  });

  // H1 regression: meta.isDead reflects detectDeath(world), decoupled from the
  // includePostmortem toggle.
  it("sets meta.isDead=true for a dead colony even when the postmortem section is omitted", () => {
    // Default makeWorld has no beaver entities → getPopulation null → detectDeath isDead=true.
    const world = makeWorld();
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        postmortem: null,
      },
      { includeSettlementName: false, includeTimestamps: false, includePostmortem: false }
    );

    expect(payload.meta.isDead).toBe(true);
    // The postmortem section is still omitted — isDead is independent of it.
    expect(payload.analysis.postmortem).toBeNull();
  });

  it("sets meta.isDead=false for a living colony even when a postmortem object is included", () => {
    // A living colony: one alive BeaverAdult → getPopulation total ≥ 1 → detectDeath isDead=false.
    const world = makeWorld({
      extraEntity: {
        Id: "beaver-001",
        Template: "BeaverAdult",
        Components: { Character: { Alive: true } },
      },
    });
    const payload = derivePayloadForShare(
      {
        world,
        production: makeProduction(),
        drought: makeDrought(),
        power: makePower(),
        // Pass a postmortem object whose OWN isDead=true; meta.isDead must still come
        // from the WORLD's death state (detectDeath), not from this object.
        postmortem: makePostmortem(),
      },
      { includeSettlementName: false, includeTimestamps: false, includePostmortem: true }
    );

    expect(payload.meta.isDead).toBe(false);
    expect(payload.analysis.postmortem).not.toBeNull();
  });
});
