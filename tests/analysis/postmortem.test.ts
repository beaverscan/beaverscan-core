// Smoke tests for analysis/postmortem: detectDeath, detectCrisis, buildTimeline,
// hypothesizeCauses, suggestPostmortemRecommendations, buildPostmortem.
// Full integration tests are added by qa-engineer in task #13.
// These tests exercise all code paths to maintain coverage above the 85% threshold.

import { describe, it, expect } from "vitest";
import { detectDeath, detectCrisis } from "@/lib/timberborn/analysis/postmortem/detect-death";
import { buildTimeline } from "@/lib/timberborn/analysis/postmortem/timeline";
import { hypothesizeCauses } from "@/lib/timberborn/analysis/postmortem/hypothesize";
import { suggestPostmortemRecommendations } from "@/lib/timberborn/analysis/postmortem/recommendations";
import { buildPostmortem } from "@/lib/timberborn/analysis/postmortem/index";
import type { DeathHypothesis } from "@/lib/timberborn/analysis/postmortem/types";
import type { ProductionBalance } from "@/lib/timberborn/analysis/production/types";
import type { PowerSummary } from "@/lib/timberborn/analysis/power/types";
import type { WorldFile } from "@/lib/timberborn/types";
import { WATER_GOOD_ID, FOOD_GOOD_IDS } from "@/lib/timberborn/analysis/production/constants";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeWorld(
  entities: WorldFile["Entities"] = [],
  singletons: Record<string, unknown> = {}
): WorldFile {
  return {
    GameVersion: "1.0.13.1",
    Singletons: {
      // 1.0 schema: MapSize.Size.{X,Y} (nested)
      MapSize: { Size: { X: 16, Y: 16 } },
      ...singletons,
    } as WorldFile["Singletons"],
    Entities: entities,
  };
}

function makeBalance(
  goodId: string,
  opts: Partial<ProductionBalance> = {}
): ProductionBalance {
  return {
    goodId,
    productionPerDay: 0,
    consumptionPerDay: 10,
    netPerDay: -10,
    currentStock: 100,
    daysUntilEmpty: 10,
    contributingBuildings: [],
    severity: "ok",
    ...opts,
  };
}

const emptyPowerSummary: PowerSummary = {
  networks: [],
  totalOutput: 0,
  totalInput: 0,
  deficit: 0,
  networksInDeficit: 0,
  networksInDeficitUnderDrought: 0,
};

// ---------------------------------------------------------------------------
// detectDeath
// ---------------------------------------------------------------------------

describe("detectDeath", () => {
  it("isDead=true when no alive beavers exist", () => {
    // 1.0 schema: population from entities (no PopulationService singleton).
    // No entities → getPopulation returns null → isDead=true.
    const world = makeWorld([], {
      DayNightCycle: { DayNumber: 45 },
    });
    const result = detectDeath(world);
    expect(result.isDead).toBe(true);
    expect(result.finalPopulation).toBe(0);
    expect(result.finalDay).toBe(45);
  });

  it("isDead=false when alive beavers exist", () => {
    const world = makeWorld([
      { Id: "a1", Template: "BeaverAdult", Components: { Character: { Alive: true } } },
      { Id: "a2", Template: "BeaverAdult", Components: { Character: { Alive: true } } },
      { Id: "c1", Template: "BeaverChild", Components: { Character: { Alive: true } } },
    ]);
    const result = detectDeath(world);
    expect(result.isDead).toBe(false);
    expect(result.finalPopulation).toBe(3);
  });

  it("isDead=true when all beavers are dead (Character.Alive===false)", () => {
    const world = makeWorld([
      { Id: "a1", Template: "BeaverAdult", Components: { Character: { Alive: false } } },
    ]);
    const result = detectDeath(world);
    expect(result.isDead).toBe(true);
    expect(result.finalPopulation).toBe(0);
  });

  it("isDead=true when no population data and no entities", () => {
    const world = makeWorld([]);
    const result = detectDeath(world);
    expect(result.isDead).toBe(true);
    expect(result.finalPopulation).toBe(0);
  });

  it("finalDay is null when DayNightCycle singleton is absent", () => {
    const world = makeWorld([]);
    const result = detectDeath(world);
    expect(result.finalDay).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// detectCrisis
// ---------------------------------------------------------------------------

describe("detectCrisis", () => {
  it("hasCrisis=false when no critical goods", () => {
    const world = makeWorld();
    const balance = [makeBalance(WATER_GOOD_ID, { severity: "warning", currentStock: 50 })];
    const signal = detectCrisis(world, balance);
    expect(signal.hasCrisis).toBe(false);
    expect(signal.criticalGoods).toHaveLength(0);
    expect(signal.estimatedDaysToCollapse).toBeNull();
  });

  it("hasCrisis=true when water is critical and stock < consumptionPerDay", () => {
    const world = makeWorld();
    const balance = [
      makeBalance(WATER_GOOD_ID, {
        severity: "critical",
        currentStock: 5,         // 5 < 10 (consumptionPerDay)
        consumptionPerDay: 10,
        daysUntilEmpty: 0.5,
      }),
    ];
    const signal = detectCrisis(world, balance);
    expect(signal.hasCrisis).toBe(true);
    expect(signal.criticalGoods).toContain(WATER_GOOD_ID);
    expect(signal.estimatedDaysToCollapse).toBeCloseTo(0.5);
  });

  it("hasCrisis=false when critical but stock >= consumptionPerDay", () => {
    const world = makeWorld();
    const balance = [
      makeBalance(WATER_GOOD_ID, {
        severity: "critical",
        currentStock: 15,         // 15 >= 10 — not imminent
        consumptionPerDay: 10,
        daysUntilEmpty: 1.5,
      }),
    ];
    const signal = detectCrisis(world, balance);
    expect(signal.hasCrisis).toBe(false);
  });

  it("estimatedDaysToCollapse is minimum across multiple critical goods", () => {
    const world = makeWorld();
    const firstFoodId = FOOD_GOOD_IDS[0] ?? "Bread";
    const balance = [
      makeBalance(WATER_GOOD_ID, {
        severity: "critical",
        currentStock: 3,
        consumptionPerDay: 10,
        daysUntilEmpty: 0.3,
      }),
      makeBalance(firstFoodId, {
        severity: "critical",
        currentStock: 2,
        consumptionPerDay: 10,
        daysUntilEmpty: 0.2,
      }),
    ];
    const signal = detectCrisis(world, balance);
    expect(signal.hasCrisis).toBe(true);
    expect(signal.estimatedDaysToCollapse).toBeCloseTo(0.2);
  });

  it("hasCrisis=true and criticalGoods includes all food goods that are critical and nearly empty", () => {
    const world = makeWorld();
    const foodId1 = FOOD_GOOD_IDS[0] ?? "Bread";
    const foodId2 = FOOD_GOOD_IDS[1] ?? "Berries";
    const balance = [
      makeBalance(foodId1, {
        severity: "critical",
        currentStock: 2,
        consumptionPerDay: 10,
        daysUntilEmpty: 0.2,
      }),
      makeBalance(foodId2, {
        severity: "critical",
        currentStock: 4,
        consumptionPerDay: 10,
        daysUntilEmpty: 0.4,
      }),
    ];
    const signal = detectCrisis(world, balance);
    expect(signal.hasCrisis).toBe(true);
    expect(signal.criticalGoods).toContain(foodId1);
    expect(signal.criticalGoods).toContain(foodId2);
    expect(signal.criticalGoods).toHaveLength(2);
    // minimum daysUntilEmpty across both
    expect(signal.estimatedDaysToCollapse).toBeCloseTo(0.2);
  });
});

// ---------------------------------------------------------------------------
// buildTimeline
// ---------------------------------------------------------------------------

describe("buildTimeline", () => {
  it("always includes colonyStart (day 1) and currentDay", () => {
    const world = makeWorld([], { DayNightCycle: { DayNumber: 42 } });
    const events = buildTimeline(world, []);
    expect(events.some((e) => e.kind === "colonyStart")).toBe(true);
    expect(events.some((e) => e.kind === "currentDay")).toBe(true);
  });

  it("events are sorted ascending by day", () => {
    const world = makeWorld([], { DayNightCycle: { DayNumber: 50 } });
    const balance = [
      makeBalance(WATER_GOOD_ID, {
        severity: "critical",
        currentStock: 0,
        consumptionPerDay: 5,
        daysUntilEmpty: 0,
      }),
    ];
    const events = buildTimeline(world, balance);
    for (let i = 1; i < events.length; i++) {
      expect(events[i].day).toBeGreaterThanOrEqual(events[i - 1].day);
    }
  });

  it("includes droughtStart when WeatherDurationService shows isDrought=true", () => {
    const world = makeWorld([], {
      DayNightCycle: { DayNumber: 20 },
      WeatherDurationService: {
        IsDrought: true,
        IsBadtide: false,
        CycleDayNumber: 3,
        CycleLength: 14,
        DroughtDuration: 8,
      },
    });
    const events = buildTimeline(world, []);
    const drought = events.find((e) => e.kind === "droughtStart");
    expect(drought).toBeDefined();
    expect(drought!.source).toBe("derived");
    // day should be roughly currentDay - cycleDayNumber = 20 - 3 = 17
    expect(drought!.day).toBe(17);
  });

  it("includes badtideStart when IsBadtide=true", () => {
    const world = makeWorld([], {
      DayNightCycle: { DayNumber: 30 },
      WeatherDurationService: { IsBadtide: true, IsDrought: false },
    });
    const events = buildTimeline(world, []);
    expect(events.some((e) => e.kind === "badtideStart")).toBe(true);
  });

  it("includes foodDepleted event when food stock is 0", () => {
    const firstFoodId = FOOD_GOOD_IDS[0] ?? "Bread";
    const world = makeWorld([], { DayNightCycle: { DayNumber: 10 } });
    const balance = [
      makeBalance(firstFoodId, { currentStock: 0, consumptionPerDay: 5, daysUntilEmpty: 0 }),
    ];
    const events = buildTimeline(world, balance);
    const depleted = events.find((e) => e.kind === "foodDepleted");
    expect(depleted).toBeDefined();
    expect(depleted!.source).toBe("estimated");
  });

  it("includes waterDepleted event when water stock is 0", () => {
    const world = makeWorld([], { DayNightCycle: { DayNumber: 10 } });
    const balance = [
      makeBalance(WATER_GOOD_ID, {
        currentStock: 0,
        consumptionPerDay: 10,
        daysUntilEmpty: 0,
        severity: "critical",
      }),
    ];
    const events = buildTimeline(world, balance);
    const depleted = events.find((e) => e.kind === "waterDepleted");
    expect(depleted).toBeDefined();
  });

  it("works without DayNightCycle (defaults to day=1)", () => {
    const world = makeWorld();
    const events = buildTimeline(world, []);
    expect(events.length).toBeGreaterThanOrEqual(2);
  });

  it("droughtStart and currentDay both present when drought active and cycleDayNumber=0", () => {
    // When cycleDayNumber is 0, droughtStartDay falls back to currentDay itself
    const world = makeWorld([], {
      DayNightCycle: { DayNumber: 30 },
      WeatherDurationService: {
        IsDrought: true,
        IsBadtide: false,
        CycleDayNumber: 0,
        CycleLength: 14,
        DroughtDuration: 8,
      },
    });
    const events = buildTimeline(world, []);
    const drought = events.find((e) => e.kind === "droughtStart");
    const current = events.find((e) => e.kind === "currentDay");
    expect(drought).toBeDefined();
    expect(current).toBeDefined();
    // Both land on day 30 when cycleDayNumber=0
    expect(drought!.day).toBe(30);
    expect(current!.day).toBe(30);
  });

  it("populationCollapse is emitted when water stock is 0 (water depleted today)", () => {
    const world = makeWorld([], { DayNightCycle: { DayNumber: 55 } });
    const balance = [
      makeBalance(WATER_GOOD_ID, {
        currentStock: 0,
        consumptionPerDay: 10,
        daysUntilEmpty: 0,
        severity: "critical",
      }),
    ];
    const events = buildTimeline(world, balance);
    const collapse = events.find((e) => e.kind === "populationCollapse");
    expect(collapse).toBeDefined();
    expect(collapse!.day).toBe(55);
    expect(collapse!.source).toBe("estimated");
  });

  it("foodDepleted uses future depletionDay when daysUntilEmpty > 0", () => {
    const firstFoodId = FOOD_GOOD_IDS[0] ?? "Bread";
    const world = makeWorld([], { DayNightCycle: { DayNumber: 10 } });
    const balance = [
      makeBalance(firstFoodId, {
        currentStock: 50,
        consumptionPerDay: 5,
        daysUntilEmpty: 5,
        severity: "warning",
      }),
    ];
    const events = buildTimeline(world, balance);
    const depleted = events.find((e) => e.kind === "foodDepleted");
    expect(depleted).toBeDefined();
    // 10 (currentDay) + 5 (daysUntilEmpty) = 15
    expect(depleted!.day).toBe(15);
    expect(depleted!.source).toBe("estimated");
  });

  it("waterDepleted uses future depletionDay when daysUntilEmpty > 0", () => {
    const world = makeWorld([], { DayNightCycle: { DayNumber: 20 } });
    const balance = [
      makeBalance(WATER_GOOD_ID, {
        currentStock: 30,
        consumptionPerDay: 10,
        daysUntilEmpty: 3,
        severity: "warning",
      }),
    ];
    const events = buildTimeline(world, balance);
    const depleted = events.find((e) => e.kind === "waterDepleted");
    expect(depleted).toBeDefined();
    // 20 + 3 = 23
    expect(depleted!.day).toBe(23);
  });
});

// ---------------------------------------------------------------------------
// hypothesizeCauses
// ---------------------------------------------------------------------------

describe("hypothesizeCauses", () => {
  it("starvation scores 90 when food critical with stock=0", () => {
    const firstFoodId = FOOD_GOOD_IDS[0] ?? "Bread";
    const world = makeWorld();
    const balance = [
      makeBalance(firstFoodId, { severity: "critical", currentStock: 0, daysUntilEmpty: 0 }),
    ];
    const hypotheses = hypothesizeCauses(world, balance, emptyPowerSummary);
    const starvation = hypotheses.find((h) => h.kind === "starvation");
    expect(starvation).toBeDefined();
    expect(starvation!.score).toBe(90);
  });

  it("thirst scores 90 when water critical with stock=0", () => {
    const world = makeWorld();
    const balance = [
      makeBalance(WATER_GOOD_ID, { severity: "critical", currentStock: 0, daysUntilEmpty: 0 }),
    ];
    const hypotheses = hypothesizeCauses(world, balance, emptyPowerSummary);
    const thirst = hypotheses.find((h) => h.kind === "thirst");
    expect(thirst).toBeDefined();
    expect(thirst!.score).toBe(90);
  });

  it("badtide scores 0 when no badtide", () => {
    const world = makeWorld([], { WeatherDurationService: { IsBadtide: false } });
    const hypotheses = hypothesizeCauses(world, [], emptyPowerSummary);
    const badtide = hypotheses.find((h) => h.kind === "badtide");
    expect(badtide!.score).toBe(0);
  });

  it("badtide scores 60 when badtide is active", () => {
    const world = makeWorld([], {
      WeatherDurationService: { IsBadtide: true, IsDrought: false },
    });
    const hypotheses = hypothesizeCauses(world, [], emptyPowerSummary);
    const badtide = hypotheses.find((h) => h.kind === "badtide");
    expect(badtide!.score).toBeGreaterThanOrEqual(60);
  });

  it("power-collapse scores 50 when 1 network in deficit", () => {
    const world = makeWorld();
    const powerSummary: PowerSummary = { ...emptyPowerSummary, networksInDeficit: 1 };
    const hypotheses = hypothesizeCauses(world, [], powerSummary);
    const powerH = hypotheses.find((h) => h.kind === "power-collapse");
    expect(powerH!.score).toBe(50);
  });

  it("power-collapse scores 70 when 2 networks in deficit", () => {
    const world = makeWorld();
    const powerSummary: PowerSummary = { ...emptyPowerSummary, networksInDeficit: 2 };
    const hypotheses = hypothesizeCauses(world, [], powerSummary);
    const powerH = hypotheses.find((h) => h.kind === "power-collapse");
    expect(powerH!.score).toBe(70);
  });

  it("power-collapse scores 85 when 3+ networks in deficit", () => {
    const world = makeWorld();
    const powerSummary: PowerSummary = { ...emptyPowerSummary, networksInDeficit: 3 };
    const hypotheses = hypothesizeCauses(world, [], powerSummary);
    const powerH = hypotheses.find((h) => h.kind === "power-collapse");
    expect(powerH!.score).toBe(85);
  });

  it("hypotheses are sorted by score descending", () => {
    const world = makeWorld();
    const hypotheses = hypothesizeCauses(world, [], emptyPowerSummary);
    for (let i = 1; i < hypotheses.length; i++) {
      expect(hypotheses[i - 1].score).toBeGreaterThanOrEqual(hypotheses[i].score);
    }
  });

  it("all 5 hypothesis kinds are present in output", () => {
    const world = makeWorld();
    const hypotheses = hypothesizeCauses(world, [], emptyPowerSummary);
    const kinds = hypotheses.map((h) => h.kind);
    expect(kinds).toContain("starvation");
    expect(kinds).toContain("thirst");
    expect(kinds).toContain("badtide");
    expect(kinds).toContain("power-collapse");
    expect(kinds).toContain("mass-leave");
  });

  it("starvation gets +20 bonus when badtide is active", () => {
    const world = makeWorld([], {
      WeatherDurationService: { IsBadtide: true, IsDrought: false },
    });
    const firstFoodId = FOOD_GOOD_IDS[0] ?? "Bread";
    const balance = [
      makeBalance(firstFoodId, { severity: "warning", currentStock: 20, daysUntilEmpty: 4 }),
    ];
    const hypotheses = hypothesizeCauses(world, balance, emptyPowerSummary);
    const starvation = hypotheses.find((h) => h.kind === "starvation");
    // warning = 30, +20 badtide bonus = 50
    expect(starvation!.score).toBe(50);
  });

  it("thirst gets +20 bonus when badtide is active (warning → 50)", () => {
    const world = makeWorld([], {
      WeatherDurationService: { IsBadtide: true, IsDrought: false },
    });
    const balance = [
      makeBalance(WATER_GOOD_ID, { severity: "warning", currentStock: 30, daysUntilEmpty: 6 }),
    ];
    const hypotheses = hypothesizeCauses(world, balance, emptyPowerSummary);
    const thirst = hypotheses.find((h) => h.kind === "thirst");
    // warning = 30, +20 badtide bonus = 50
    expect(thirst!.score).toBe(50);
  });

  it("badtide scores 90 when badtide active and thirst is critical+empty", () => {
    const world = makeWorld([], {
      WeatherDurationService: { IsBadtide: true, IsDrought: false },
    });
    const balance = [
      makeBalance(WATER_GOOD_ID, {
        severity: "critical",
        currentStock: 0,
        daysUntilEmpty: 0,
      }),
    ];
    const hypotheses = hypothesizeCauses(world, balance, emptyPowerSummary);
    const badtide = hypotheses.find((h) => h.kind === "badtide");
    // thirst >= 90 (critical+empty with +20 bonus = 110 → clamped to 100)
    // badtide: 60 base + 30 bonus (hasCritical) = 90
    expect(badtide!.score).toBe(90);
  });

  it("starvation scores 60 when food critical but stock > 0", () => {
    const firstFoodId = FOOD_GOOD_IDS[0] ?? "Bread";
    const world = makeWorld();
    const balance = [
      makeBalance(firstFoodId, { severity: "critical", currentStock: 5, daysUntilEmpty: 2 }),
    ];
    const hypotheses = hypothesizeCauses(world, balance, emptyPowerSummary);
    const starvation = hypotheses.find((h) => h.kind === "starvation");
    expect(starvation!.score).toBe(60);
  });

  it("thirst scores 30 when water is warning", () => {
    const world = makeWorld();
    const balance = [
      makeBalance(WATER_GOOD_ID, { severity: "warning", currentStock: 30, daysUntilEmpty: 6 }),
    ];
    const hypotheses = hypothesizeCauses(world, balance, emptyPowerSummary);
    const thirst = hypotheses.find((h) => h.kind === "thirst");
    expect(thirst!.score).toBe(30);
  });

  it("thirst baseline score=10 when water is ok", () => {
    const world = makeWorld();
    const balance = [makeBalance(WATER_GOOD_ID, { severity: "ok", currentStock: 500, daysUntilEmpty: null })];
    const hypotheses = hypothesizeCauses(world, balance, emptyPowerSummary);
    const thirst = hypotheses.find((h) => h.kind === "thirst");
    expect(thirst!.score).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// suggestPostmortemRecommendations
// ---------------------------------------------------------------------------

describe("suggestPostmortemRecommendations", () => {
  it("returns colonyHealthy when no hypothesis exceeds threshold", () => {
    const hypotheses = [
      { kind: "starvation" as const, score: 10, i18nKey: "hypotheses.starvation", params: {} },
      { kind: "thirst" as const, score: 10, i18nKey: "hypotheses.thirst", params: {} },
      { kind: "badtide" as const, score: 0, i18nKey: "hypotheses.badtide", params: {} },
      { kind: "power-collapse" as const, score: 0, i18nKey: "hypotheses.power-collapse", params: {} },
      { kind: "mass-leave" as const, score: 0, i18nKey: "hypotheses.mass-leave", params: {} },
    ];
    const recs = suggestPostmortemRecommendations(hypotheses);
    expect(recs).toHaveLength(1);
    expect(recs[0].i18nKey).toBe("recommendations.colonyHealthy");
  });

  it("maps starvation hypothesis to buildMoreFarms recommendation", () => {
    const hypotheses = [
      { kind: "starvation" as const, score: 90, i18nKey: "hypotheses.starvation", params: {} },
    ];
    const recs = suggestPostmortemRecommendations(hypotheses);
    expect(recs.some((r) => r.i18nKey === "recommendations.buildMoreFarms")).toBe(true);
  });

  it("maps thirst hypothesis to buildWaterStorage recommendation", () => {
    const hypotheses = [
      { kind: "thirst" as const, score: 60, i18nKey: "hypotheses.thirst", params: {} },
    ];
    const recs = suggestPostmortemRecommendations(hypotheses);
    expect(recs.some((r) => r.i18nKey === "recommendations.buildWaterStorage")).toBe(true);
  });

  it("maps badtide hypothesis to filterBadwater recommendation", () => {
    const hypotheses = [
      { kind: "badtide" as const, score: 60, i18nKey: "hypotheses.badtide", params: {} },
    ];
    const recs = suggestPostmortemRecommendations(hypotheses);
    expect(recs.some((r) => r.i18nKey === "recommendations.filterBadwater")).toBe(true);
  });

  it("maps power-collapse to addConstantPower with networksInDeficit param", () => {
    const hypotheses = [
      {
        kind: "power-collapse" as const,
        score: 70,
        i18nKey: "hypotheses.power-collapse",
        params: { networksInDeficit: 2 },
      },
    ];
    const recs = suggestPostmortemRecommendations(hypotheses);
    const rec = recs.find((r) => r.i18nKey === "recommendations.addConstantPower");
    expect(rec).toBeDefined();
    expect(rec!.params.networksInDeficit).toBe(2);
  });

  it("maps mass-leave to monitorWellbeing recommendation", () => {
    const hypotheses = [
      { kind: "mass-leave" as const, score: 50, i18nKey: "hypotheses.mass-leave", params: {} },
    ];
    const recs = suggestPostmortemRecommendations(hypotheses);
    expect(recs.some((r) => r.i18nKey === "recommendations.monitorWellbeing")).toBe(true);
  });

  it("does not exceed 4 recommendations", () => {
    const hypotheses: DeathHypothesis[] = [
      { kind: "starvation", score: 90, i18nKey: "hypotheses.starvation", params: {} },
      { kind: "thirst", score: 85, i18nKey: "hypotheses.thirst", params: {} },
      { kind: "badtide", score: 80, i18nKey: "hypotheses.badtide", params: {} },
      { kind: "power-collapse", score: 70, i18nKey: "hypotheses.power-collapse", params: { networksInDeficit: 1 } },
      { kind: "mass-leave", score: 60, i18nKey: "hypotheses.mass-leave", params: {} },
    ];
    const recs = suggestPostmortemRecommendations(hypotheses);
    expect(recs.length).toBeLessThanOrEqual(4);
  });
});

// ---------------------------------------------------------------------------
// buildPostmortem (orchestrator)
// ---------------------------------------------------------------------------

describe("buildPostmortem", () => {
  it("returns isDead=true with full postmortem structure when population=0", () => {
    // 1.0 schema: population from entities.
    const world = makeWorld([], {
      DayNightCycle: { DayNumber: 87 },
    });
    const result = buildPostmortem(world, [], emptyPowerSummary);

    expect(result.isDead).toBe(true);
    expect(result.finalPopulation).toBe(0);
    expect(result.finalDay).toBe(87);
    expect(Array.isArray(result.timeline)).toBe(true);
    expect(Array.isArray(result.hypotheses)).toBe(true);
    expect(Array.isArray(result.recommendations)).toBe(true);
    expect(result.hypotheses.length).toBe(5);
  });

  it("returns isDead=false for a living colony", () => {
    const world = makeWorld([
      ...Array.from({ length: 20 }, (_, i) => ({ Id: `a${i}`, Template: "BeaverAdult", Components: { Character: { Alive: true } } })),
      ...Array.from({ length: 5 }, (_, i) => ({ Id: `c${i}`, Template: "BeaverChild", Components: { Character: { Alive: true } } })),
    ]);
    const result = buildPostmortem(world, [], emptyPowerSummary);
    expect(result.isDead).toBe(false);
    expect(result.finalPopulation).toBe(25);
  });
});
