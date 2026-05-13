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
import { ALL_BUILDINGS, ALL_RECIPES } from "@/lib/timberborn/catalog";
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
