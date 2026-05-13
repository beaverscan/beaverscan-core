import { describe, it, expect } from "vitest";
import {
  ALL_GOODS,
  ALL_BUILDINGS,
  ALL_RECIPES,
  getGood,
  getBuilding,
  assertCatalogIntegrity,
} from "@/lib/timberborn/catalog";

describe("assertCatalogIntegrity", () => {
  it("returns an empty violations array with the current catalog data", () => {
    // reason: assertCatalogIntegrity returns IntegrityViolation[], not a Result type.
    // An empty array means the catalog is internally consistent.
    const violations = assertCatalogIntegrity();
    expect(violations).toEqual([]);
  });
});

describe("no duplicate ids within each list", () => {
  it("ALL_GOODS has no duplicate ids", () => {
    const ids = ALL_GOODS.map((g) => g.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it("ALL_BUILDINGS has no duplicate templateNames", () => {
    const names = ALL_BUILDINGS.map((b) => b.templateName);
    const unique = new Set(names);
    expect(unique.size).toBe(names.length);
  });

  it("ALL_RECIPES has no duplicate ids", () => {
    const ids = ALL_RECIPES.map((r) => r.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });
});

describe("cross-reference: recipes reference existing buildings and goods", () => {
  it("every recipe.buildingTemplateName resolves via getBuilding", () => {
    const unresolved = ALL_RECIPES.filter((r) => getBuilding(r.buildingTemplateName) === null);
    // report all broken refs at once so failures are actionable
    expect(unresolved.map((r) => r.id)).toEqual([]);
  });

  it("every recipe input and output goodId resolves via getGood", () => {
    const brokenRefs: string[] = [];
    for (const r of ALL_RECIPES) {
      for (const entry of [...r.inputs, ...r.outputs]) {
        if (getGood(entry.goodId) === null) {
          brokenRefs.push(`recipe ${r.id} → good "${entry.goodId}"`);
        }
      }
    }
    expect(brokenRefs).toEqual([]);
  });
});

describe("cross-reference: building build costs reference existing goods", () => {
  it("every building.buildCost[i].goodId resolves via getGood when buildCost is not null", () => {
    const brokenRefs: string[] = [];
    for (const b of ALL_BUILDINGS) {
      if (b.buildCost === null) continue;
      for (const entry of b.buildCost) {
        if (getGood(entry.goodId) === null) {
          brokenRefs.push(`building ${b.templateName} buildCost → good "${entry.goodId}"`);
        }
      }
    }
    expect(brokenRefs).toEqual([]);
  });
});

describe("faction completeness", () => {
  it("every building has at least one faction entry", () => {
    const missing = ALL_BUILDINGS.filter((b) => b.factions.length < 1);
    expect(missing.map((b) => b.templateName)).toEqual([]);
  });
});
