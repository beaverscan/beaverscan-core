// Tests for analysis/drought: classifyDroughtScenario, projectSurvival, projectStock30Days.
// Pure domain tests — no React, no DOM. Node environment only.
//
// Constants used in assertions:
//   DEFAULT_SHORT_DROUGHT_DAYS = 3
//   DEFAULT_LONG_DROUGHT_DAYS  = 8
//   DEFAULT_BADTIDE_DAYS       = 7
//   ADULT_WATER_PER_DAY        = 2.12
//   ADULT_FOOD_PER_DAY         = 2.67
//   CHILD_WATER_PER_DAY        = 2.12  (same as adult currently)
//   CHILD_FOOD_PER_DAY         = 2.67  (same as adult currently)
//   PROJECTION_DAYS            = 30

import { describe, it, expect } from "vitest";
import { classifyDroughtScenario } from "@/lib/timberborn/analysis/drought/classify-scenario";
import { projectSurvival } from "@/lib/timberborn/analysis/drought/project-survival";
import { projectStock30Days } from "@/lib/timberborn/analysis/drought/project-stock";
import {
  DEFAULT_SHORT_DROUGHT_DAYS,
  DEFAULT_LONG_DROUGHT_DAYS,
  DEFAULT_BADTIDE_DAYS,
  PROJECTION_DAYS,
  ADULT_FOOD_PER_DAY,
  ADULT_WATER_PER_DAY,
  FOOD_GOOD_IDS,
  WATER_GOOD_ID,
} from "@/lib/timberborn/analysis/drought/constants";
import type { WorldFile } from "@/lib/timberborn/types";
import type { ProductionBalance } from "@/lib/timberborn/analysis/production/types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeWorld(
  entities: WorldFile["Entities"],
  singletons: Record<string, unknown> = {}
): WorldFile {
  return {
    GameVersion: "1.0.13.1",
    // 1.0 schema: MapSize.Size.{X,Y} (nested)
    Singletons: {
      MapSize: { Size: { X: 4, Y: 4 } },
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
  return { Id: id, Template: templateName, Components: components };
}

function makeWorldWithWeather(opts: {
  isDrought?: boolean;
  isBadtide?: boolean;
  cycleDayNumber?: number;
  cycleLength?: number;
  droughtDuration?: number;
  adults?: number;
  children?: number;
  waterStock?: number;
  foodStock?: number;
}) {
  const svc: Record<string, unknown> = {};
  if (opts.isDrought !== undefined) svc["IsDrought"] = opts.isDrought;
  if (opts.isBadtide !== undefined) svc["IsBadtide"] = opts.isBadtide;
  if (opts.cycleDayNumber !== undefined) svc["CycleDayNumber"] = opts.cycleDayNumber;
  if (opts.cycleLength !== undefined) svc["CycleLength"] = opts.cycleLength;
  if (opts.droughtDuration !== undefined) svc["DroughtDuration"] = opts.droughtDuration;

  const singletons: Record<string, unknown> = {
    WeatherDurationService: svc,
  };

  // 1.0 schema: population from entities, not PopulationService singleton.
  const entities: WorldFile["Entities"] = [];

  if (opts.adults !== undefined && opts.adults > 0) {
    for (let i = 0; i < opts.adults; i++) {
      entities.push(makeEntity(`adult-${i}`, "BeaverAdult", { Character: { Alive: true } }));
    }
  }
  if (opts.children !== undefined && opts.children > 0) {
    for (let i = 0; i < opts.children; i++) {
      entities.push(makeEntity(`child-${i}`, "BeaverChild", { Character: { Alive: true } }));
    }
  }

  if (opts.waterStock !== undefined && opts.waterStock > 0) {
    entities.push(
      makeEntity("water-store", "Reservoir", {
        BlockObject: { Coordinates: { X: 0, Y: 0, Z: 0 } },
        Inventory: {
          Storage: [{ Good: { Id: "Water" }, Amount: opts.waterStock }],
        },
      })
    );
  }
  if (opts.foodStock !== undefined && opts.foodStock > 0 && FOOD_GOOD_IDS.length > 0) {
    entities.push(
      makeEntity("food-store", "Warehouse", {
        BlockObject: { Coordinates: { X: 1, Y: 0, Z: 0 } },
        Inventory: {
          Storage: [{ Good: { Id: FOOD_GOOD_IDS[0] }, Amount: opts.foodStock }],
        },
      })
    );
  }

  return makeWorld(entities, singletons);
}

// ---------------------------------------------------------------------------
// classifyDroughtScenario
// ---------------------------------------------------------------------------

describe("classifyDroughtScenario", () => {
  it("returns defaults when WeatherDurationService singleton is absent", () => {
    const world = makeWorld([]);
    const summary = classifyDroughtScenario(world);

    expect(summary.current.isDrought).toBe(false);
    expect(summary.current.isBadtide).toBe(false);
    expect(summary.current.cycleDayNumber).toBeNull();
    expect(summary.current.cycleLength).toBeNull();
    expect(summary.current.daysRemaining).toBeNull();

    expect(summary.nextDrought.lengthDays).toBe(DEFAULT_LONG_DROUGHT_DAYS);
    expect(summary.nextDrought.isDefault).toBe(true);
    expect(summary.nextBadtide.lengthDays).toBe(DEFAULT_BADTIDE_DAYS);
    expect(summary.nextBadtide.isDefault).toBe(true);
  });

  it("reads a complete singleton and maps all fields correctly", () => {
    const world = makeWorldWithWeather({
      isDrought: true,
      isBadtide: false,
      cycleDayNumber: 3,
      cycleLength: 20,
      droughtDuration: 8,
    });

    const summary = classifyDroughtScenario(world);

    expect(summary.current.isDrought).toBe(true);
    expect(summary.current.isBadtide).toBe(false);
    expect(summary.current.cycleDayNumber).toBe(3);
    expect(summary.current.cycleLength).toBe(20);
  });

  it("uses DroughtDuration from save for nextDrought.lengthDays when present", () => {
    const world = makeWorldWithWeather({
      isDrought: false,
      droughtDuration: 10,
    });

    const summary = classifyDroughtScenario(world);
    expect(summary.nextDrought.lengthDays).toBe(10);
    expect(summary.nextDrought.isDefault).toBe(false);
  });

  it("falls back to DEFAULT_LONG_DROUGHT_DAYS when DroughtDuration is absent", () => {
    // Singleton present but no DroughtDuration field
    const world = makeWorld([], {
      WeatherDurationService: { IsDrought: false, CycleDayNumber: 5 },
    });

    const summary = classifyDroughtScenario(world);
    expect(summary.nextDrought.lengthDays).toBe(DEFAULT_LONG_DROUGHT_DAYS);
    expect(summary.nextDrought.isDefault).toBe(true);
  });

  it("nextBadtide always uses DEFAULT_BADTIDE_DAYS regardless of singleton fields", () => {
    const world = makeWorldWithWeather({
      isDrought: false,
      droughtDuration: 5,
      cycleLength: 30,
    });

    const summary = classifyDroughtScenario(world);
    expect(summary.nextBadtide.lengthDays).toBe(DEFAULT_BADTIDE_DAYS);
    expect(summary.nextBadtide.isDefault).toBe(true);
  });

  it("computes daysRemaining correctly during active drought", () => {
    // droughtDuration=8, cycleDayNumber=3 → remaining = 8 - 3 = 5
    const world = makeWorldWithWeather({
      isDrought: true,
      cycleDayNumber: 3,
      droughtDuration: 8,
    });

    const summary = classifyDroughtScenario(world);
    expect(summary.current.daysRemaining).toBe(5);
  });

  it("clamps daysRemaining to 0 when cycleDayNumber > droughtDuration", () => {
    // cycleDayNumber=10 > droughtDuration=8 → clamped to 0
    const world = makeWorldWithWeather({
      isDrought: true,
      cycleDayNumber: 10,
      droughtDuration: 8,
    });

    const summary = classifyDroughtScenario(world);
    expect(summary.current.daysRemaining).toBe(0);
  });

  it("daysRemaining is null when not in drought", () => {
    const world = makeWorldWithWeather({
      isDrought: false,
      cycleDayNumber: 5,
      droughtDuration: 8,
    });

    const summary = classifyDroughtScenario(world);
    expect(summary.current.daysRemaining).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// projectSurvival
// ---------------------------------------------------------------------------

describe("projectSurvival", () => {
  it("returns 3 projections covering short, long, badtide scenarios", () => {
    const world = makeWorldWithWeather({ adults: 5, waterStock: 100, foodStock: 100 });
    const result = projectSurvival(world);

    expect(result.short.kind).toBe("short");
    expect(result.long.kind).toBe("long");
    expect(result.badtide.kind).toBe("badtide");
  });

  it("short projection uses DEFAULT_SHORT_DROUGHT_DAYS", () => {
    const world = makeWorldWithWeather({ adults: 5, waterStock: 100, foodStock: 100 });
    const result = projectSurvival(world);
    expect(result.short.lengthDays).toBe(DEFAULT_SHORT_DROUGHT_DAYS);
  });

  it("long projection uses DEFAULT_LONG_DROUGHT_DAYS", () => {
    const world = makeWorldWithWeather({ adults: 5, waterStock: 100, foodStock: 100 });
    const result = projectSurvival(world);
    expect(result.long.lengthDays).toBe(DEFAULT_LONG_DROUGHT_DAYS);
  });

  it("badtide projection uses DEFAULT_BADTIDE_DAYS", () => {
    const world = makeWorldWithWeather({ adults: 5, waterStock: 100, foodStock: 100 });
    const result = projectSurvival(world);
    expect(result.badtide.lengthDays).toBe(DEFAULT_BADTIDE_DAYS);
  });

  it("waterNeeded = dailyConsumption * lengthDays for 10 adults", () => {
    const adults = 10;
    const world = makeWorldWithWeather({ adults, waterStock: 1000, foodStock: 1000 });
    const result = projectSurvival(world);

    const expectedWaterLong = adults * ADULT_WATER_PER_DAY * DEFAULT_LONG_DROUGHT_DAYS;
    expect(result.long.waterNeeded).toBeCloseTo(expectedWaterLong, 5);
  });

  it("foodNeeded = dailyConsumption * lengthDays for 5 adults", () => {
    const adults = 5;
    const world = makeWorldWithWeather({ adults, waterStock: 500, foodStock: 500 });
    const result = projectSurvival(world);

    const expectedFoodShort = adults * ADULT_FOOD_PER_DAY * DEFAULT_SHORT_DROUGHT_DAYS;
    expect(result.short.foodNeeded).toBeCloseTo(expectedFoodShort, 5);
  });

  it("waterMarginPct is positive when stock exceeds need (colony survives)", () => {
    // 10 adults, 8-day drought needs 10 * 2.12 * 8 = 169.6 water; stock = 500
    const world = makeWorldWithWeather({ adults: 10, waterStock: 500, foodStock: 500 });
    const result = projectSurvival(world);
    expect(result.long.waterMarginPct).not.toBeNull();
    expect(result.long.waterMarginPct!).toBeGreaterThan(0);
    expect(result.long.waterCollapseDay).toBeNull();
  });

  it("waterMarginPct is negative and waterCollapseDay is set when stock insufficient", () => {
    // 10 adults, 8-day drought needs 169.6 water; stock = 10 → insufficient
    const world = makeWorldWithWeather({ adults: 10, waterStock: 10, foodStock: 500 });
    const result = projectSurvival(world);
    expect(result.long.waterMarginPct).not.toBeNull();
    expect(result.long.waterMarginPct!).toBeLessThan(0);
    expect(result.long.waterCollapseDay).not.toBeNull();
    expect(result.long.waterCollapseDay!).toBeLessThanOrEqual(DEFAULT_LONG_DROUGHT_DAYS);
  });

  it("waterMarginPct is null when needed=0 (no population)", () => {
    const world = makeWorldWithWeather({ waterStock: 100, foodStock: 100 });
    // No PopulationService → dailyConsumption = 0 → needed = 0
    const result = projectSurvival(world);
    expect(result.long.waterMarginPct).toBeNull();
    expect(result.long.waterCollapseDay).toBeNull();
  });

  it("is deterministic — same input produces same output", () => {
    const world = makeWorldWithWeather({
      adults: 8,
      children: 2,
      waterStock: 300,
      foodStock: 200,
    });
    const resultA = projectSurvival(world);
    const resultB = projectSurvival(world);
    expect(resultA).toEqual(resultB);
  });

  it("waterCollapseDay is 1-based within [1, lengthDays]", () => {
    // Stock barely covers 0.5 days → should collapse on day 1
    const adults = 10;
    const dailyWater = adults * ADULT_WATER_PER_DAY;
    const halfDayStock = dailyWater * 0.5; // collapseDay = ceil(0.5) = 1

    const world = makeWorldWithWeather({
      adults,
      waterStock: Math.floor(halfDayStock),
      foodStock: 1000,
    });
    const result = projectSurvival(world);
    expect(result.long.waterCollapseDay).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// projectStock30Days
// ---------------------------------------------------------------------------

describe("projectStock30Days", () => {
  it("returns exactly 30 data points", () => {
    const world = makeWorldWithWeather({ adults: 5, waterStock: 200, foodStock: 200 });
    const points = projectStock30Days(world, []);
    expect(points).toHaveLength(PROJECTION_DAYS);
  });

  it("day indices run from 1 to 30", () => {
    const world = makeWorldWithWeather({ adults: 5, waterStock: 200, foodStock: 200 });
    const points = projectStock30Days(world, []);
    expect(points[0].day).toBe(1);
    expect(points[PROJECTION_DAYS - 1].day).toBe(PROJECTION_DAYS);
    for (let i = 0; i < PROJECTION_DAYS; i++) {
      expect(points[i].day).toBe(i + 1);
    }
  });

  it("water stock decreases during drought phase (days 1..DEFAULT_LONG_DROUGHT_DAYS)", () => {
    const adults = 5;
    const waterStock = 500;
    const world = makeWorldWithWeather({ adults, waterStock, foodStock: 500 });
    const points = projectStock30Days(world, []);

    // During drought: stock should decrease each day (no production)
    for (let i = 1; i < DEFAULT_LONG_DROUGHT_DAYS; i++) {
      expect(points[i].water).toBeLessThan(points[i - 1].water);
    }
  });

  it("water stock resumes growth in post-drought phase when production > consumption", () => {
    // 1 adult: 2.12 water/day consumption; production balance of 20 water/day
    const adults = 1;
    const waterStock = 50;
    const waterProductionPerDay = 20;

    const world = makeWorldWithWeather({ adults, waterStock, foodStock: 200 });
    const balance: ProductionBalance[] = [
      {
        goodId: WATER_GOOD_ID,
        productionPerDay: waterProductionPerDay,
        consumptionPerDay: 0,
        netPerDay: waterProductionPerDay,
        currentStock: waterStock,
        daysUntilEmpty: null,
        contributingBuildings: [],
        severity: "ok",
      },
    ];

    const points = projectStock30Days(world, balance);

    // Post-drought phase: day DEFAULT_LONG_DROUGHT_DAYS+1 onwards, stock should grow
    const firstPostDroughtIdx = DEFAULT_LONG_DROUGHT_DAYS; // 0-based index for day 9
    const lastIdx = PROJECTION_DAYS - 1;
    // Stock at day 30 should be greater than stock at day 9 (if production > consumption)
    expect(points[lastIdx].water).toBeGreaterThan(points[firstPostDroughtIdx].water);
  });

  it("stock is clamped to 0 — never goes negative", () => {
    // 100 adults consuming all water quickly; minimal stock
    const adults = 100;
    const waterStock = 5;
    const world = makeWorldWithWeather({ adults, waterStock, foodStock: 5 });
    const points = projectStock30Days(world, []);

    for (const point of points) {
      expect(point.water).toBeGreaterThanOrEqual(0);
      expect(point.food).toBeGreaterThanOrEqual(0);
    }
  });

  it("with zero population and zero production, stock remains flat", () => {
    // No population, no balance → daily consumption = 0, no production
    const world = makeWorldWithWeather({ waterStock: 100, foodStock: 100 });
    const points = projectStock30Days(world, []);

    // All points should have the same water stock (no change)
    for (const point of points) {
      expect(point.water).toBe(100);
      expect(point.food).toBe(100);
    }
  });

  it("food stock decreases during drought phase (days 1..DEFAULT_LONG_DROUGHT_DAYS)", () => {
    const adults = 4;
    const world = makeWorldWithWeather({ adults, waterStock: 500, foodStock: 500 });
    const points = projectStock30Days(world, []);

    // Food should decrease each day during drought (no production)
    for (let i = 1; i < DEFAULT_LONG_DROUGHT_DAYS; i++) {
      expect(points[i].food).toBeLessThan(points[i - 1].food);
    }
  });

  it("is deterministic — same input produces same output", () => {
    const world = makeWorldWithWeather({
      adults: 6,
      children: 2,
      waterStock: 300,
      foodStock: 300,
    });
    const balance: ProductionBalance[] = [
      {
        goodId: WATER_GOOD_ID,
        productionPerDay: 5,
        consumptionPerDay: 0,
        netPerDay: 5,
        currentStock: 300,
        daysUntilEmpty: null,
        contributingBuildings: [],
        severity: "ok",
      },
    ];

    const resultA = projectStock30Days(world, balance);
    const resultB = projectStock30Days(world, balance);
    expect(resultA).toEqual(resultB);
  });
});
