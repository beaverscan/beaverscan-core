/**
 * coverage.test.ts
 *
 * Guards that the v0 catalog covers the minimum set of buildings and recipes
 * promised by the product requirements. These are regression tests: if someone
 * accidentally deletes LumberMill from buildings.json the failure will be loud
 * and immediately actionable rather than silently breaking analysis functions.
 *
 * "Coverage" here refers to catalog coverage (which concepts are represented),
 * NOT code-coverage instrumentation.
 */

import { describe, it, expect } from "vitest";
import { ALL_BUILDINGS, ALL_RECIPES, getBuildingByEntityTemplate } from "@/lib/timberborn/catalog";
import type { Faction } from "@/lib/timberborn/catalog";

// ---------------------------------------------------------------------------
// Helpers scoped to this file
// ---------------------------------------------------------------------------

function buildingsForFactionAndCategory(faction: Faction, category: string): typeof ALL_BUILDINGS {
  return ALL_BUILDINGS.filter(
    (b) => b.factions.includes(faction) && b.category === category
  );
}

// ---------------------------------------------------------------------------
// Housing coverage per faction
// ---------------------------------------------------------------------------

describe("catalog coverage — housing per faction", () => {
  it("Folktails has at least one housing building", () => {
    expect(buildingsForFactionAndCategory("Folktails", "housing").length).toBeGreaterThanOrEqual(1);
  });

  it("IronTeeth has at least one housing building", () => {
    expect(buildingsForFactionAndCategory("IronTeeth", "housing").length).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// Food production coverage per faction
// ---------------------------------------------------------------------------

describe("catalog coverage — food buildings per faction", () => {
  it("Folktails has at least one food building", () => {
    expect(buildingsForFactionAndCategory("Folktails", "food").length).toBeGreaterThanOrEqual(1);
  });

  it("IronTeeth has at least one food building", () => {
    expect(buildingsForFactionAndCategory("IronTeeth", "food").length).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// Water coverage per faction
// ---------------------------------------------------------------------------

describe("catalog coverage — water buildings per faction", () => {
  it("Folktails has at least one water building", () => {
    expect(buildingsForFactionAndCategory("Folktails", "water").length).toBeGreaterThanOrEqual(1);
  });

  it("IronTeeth has at least one water building", () => {
    expect(buildingsForFactionAndCategory("IronTeeth", "water").length).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// Power coverage per faction
// ---------------------------------------------------------------------------

describe("catalog coverage — power buildings per faction", () => {
  it("Folktails has at least one power building", () => {
    expect(buildingsForFactionAndCategory("Folktails", "power").length).toBeGreaterThanOrEqual(1);
  });

  it("IronTeeth has at least one power building", () => {
    expect(buildingsForFactionAndCategory("IronTeeth", "power").length).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// Wood processing coverage (Logs and Planks are the economy backbone)
// ---------------------------------------------------------------------------

describe("catalog coverage — wood category", () => {
  it("at least one building with category wood exists", () => {
    const woodBuildings = ALL_BUILDINGS.filter((b) => b.category === "wood");
    expect(woodBuildings.length).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// Key recipe outputs — guard against accidental deletion of core recipes
// ---------------------------------------------------------------------------

describe("catalog coverage — key recipe outputs", () => {
  const KEY_OUTPUTS = ["Plank", "Gear", "MetalBlock", "Bread", "WheatFlour"] as const;

  for (const goodId of KEY_OUTPUTS) {
    it(`at least one recipe produces ${goodId}`, () => {
      const producers = ALL_RECIPES.filter((r) =>
        r.outputs.some((o) => o.goodId === goodId)
      );
      expect(producers.length).toBeGreaterThanOrEqual(1);
    });
  }
});

// ---------------------------------------------------------------------------
// Timberborn 1.0 faction-suffix resolution via getBuildingByEntityTemplate
// ---------------------------------------------------------------------------

describe("catalog coverage — getBuildingByEntityTemplate resolves 1.0 save templates", () => {
  it("catalog has at least 65 buildings total", () => {
    expect(ALL_BUILDINGS.length).toBeGreaterThanOrEqual(65);
  });

  const KNOWN_1_0_TEMPLATES = [
    "LumberjackFlag.Folktails",
    "WaterPump.Folktails",
    "Grill.Folktails",
    "Lodge.Folktails",
    "Forester.Folktails",
    "LumberMill.Folktails",
    "GearWorkshop.Folktails",
    "TripleLodge.Folktails",
    "TappersShack.Folktails",
    "WindTurbine.Folktails",
    "WaterWheel.Folktails",
    "Smelter.Folktails",
    "AquaticFarmhouse.Folktails",
    "WoodWorkshop.Folktails",
    "Beehive.Folktails",
    "EfficientFarmHouse.Folktails",
    "PowerShaft.Folktails",
    "VerticalPowerShaft.Folktails",
    "LargeWindTurbine.Folktails",
    "LargePile.Folktails",
    "MediumWarehouse.Folktails",
    "GathererFlag.Folktails",
    "Inventor.Folktails",
    "TeethGrindstone.Folktails",
    "Stairs.Folktails",
    "Platform.Folktails",
    "DoublePlatform.Folktails",
    "TriplePlatform.Folktails",
    "ImpermeableFloor.Folktails",
    "ContaminationBarrier.Folktails",
    "Levee.Folktails",
    // suffix-less templates present in 1.0 saves
    "Path",
    "TerrainBlock.Folktails",
  ] as const;

  it(`resolves at least 30 known Timberborn 1.0 templates via getBuildingByEntityTemplate`, () => {
    const resolved = KNOWN_1_0_TEMPLATES.filter(
      (t) => getBuildingByEntityTemplate(t) !== null
    );
    expect(resolved.length).toBeGreaterThanOrEqual(30);
  });

  for (const template of KNOWN_1_0_TEMPLATES) {
    it(`resolves "${template}"`, () => {
      expect(getBuildingByEntityTemplate(template)).not.toBeNull();
    });
  }
});
