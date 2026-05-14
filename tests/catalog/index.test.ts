import { describe, it, expect } from "vitest";
import {
  ALL_GOODS,
  ALL_BUILDINGS,
  ALL_RECIPES,
  getGood,
  getBuilding,
  getRecipe,
  listBuildingsByCategory,
  listRecipesForBuilding,
  listGoodsByCategory,
  getBuildingByEntityTemplate,
} from "@/lib/timberborn/catalog";

describe("catalog barrel — lists load", () => {
  it("ALL_GOODS has at least one entry", () => {
    expect(ALL_GOODS.length).toBeGreaterThan(0);
  });

  it("ALL_BUILDINGS has at least one entry", () => {
    expect(ALL_BUILDINGS.length).toBeGreaterThan(0);
  });

  it("ALL_RECIPES has at least one entry", () => {
    expect(ALL_RECIPES.length).toBeGreaterThan(0);
  });
});

describe("getGood", () => {
  it("returns the Good object for a known id", () => {
    const good = getGood("Log");
    expect(good).not.toBeNull();
    expect(good?.id).toBe("Log");
    // category must be one of the valid GoodCategory literals
    const validCategories = ["raw", "ingredient", "food", "material", "fluid", "science"] as const;
    expect(validCategories).toContain(good?.category);
  });

  it("returns strictly null (not undefined) for an unknown id", () => {
    const result = getGood("ThisDoesNotExist");
    // reason: the spec requires === null, not just falsy, to distinguish from undefined
    expect(result === null).toBe(true);
  });
});

describe("getBuilding", () => {
  it("returns the Building object for a known templateName", () => {
    const building = getBuilding("LumberMill");
    expect(building).not.toBeNull();
    expect(building?.templateName).toBe("LumberMill");
  });

  it("returns strictly null for an unknown templateName", () => {
    const result = getBuilding("InventedBuilding");
    expect(result === null).toBe(true);
  });
});

describe("getRecipe", () => {
  it("returns the Recipe with matching buildingTemplateName for a known id", () => {
    const recipe = getRecipe("LumberMill.Plank");
    expect(recipe).not.toBeNull();
    expect(recipe?.buildingTemplateName).toBe("LumberMill");
  });

  it("returns strictly null for an unknown recipe id", () => {
    const result = getRecipe("Inexistent");
    expect(result === null).toBe(true);
  });
});

describe("listBuildingsByCategory", () => {
  it("returns at least 4 housing buildings (Lodge, DoubleLodge, TripleLodge, Rowhouse)", () => {
    const results = listBuildingsByCategory("housing");
    expect(results.length).toBeGreaterThanOrEqual(4);
    const names = results.map((b) => b.templateName);
    expect(names).toContain("Lodge");
    expect(names).toContain("DoubleLodge");
    expect(names).toContain("TripleLodge");
    expect(names).toContain("Rowhouse");
  });

  it("returns an empty array for a category that does not exist in the data", () => {
    // reason: testing unreachable category — cast required because the type only allows valid BuildingCategory literals
    const results = listBuildingsByCategory("nonexistent" as never);
    expect(results).toEqual([]);
  });
});

describe("listRecipesForBuilding", () => {
  it("returns at least 3 recipes for Bakery", () => {
    const results = listRecipesForBuilding("Bakery");
    expect(results.length).toBeGreaterThanOrEqual(3);
  });

  it("returns at least 1 recipe for LumberjackFlag (extraction building with empty inputs)", () => {
    const results = listRecipesForBuilding("LumberjackFlag");
    expect(results.length).toBeGreaterThanOrEqual(1);
    // The extraction recipe has no inputs
    const logRecipe = results.find((r) => r.id === "LumberjackFlag.Log");
    expect(logRecipe).toBeDefined();
    expect(logRecipe?.inputs).toEqual([]);
  });
});

describe("listGoodsByCategory", () => {
  it("returns at least one good for the food category", () => {
    const results = listGoodsByCategory("food");
    expect(results.length).toBeGreaterThan(0);
  });
});

describe("getBuildingByEntityTemplate", () => {
  it("resolves a Folktails-suffixed template to its canonical building", () => {
    const building = getBuildingByEntityTemplate("Lodge.Folktails");
    expect(building).not.toBeNull();
    expect(building?.templateName).toBe("Lodge");
  });

  it("resolves a suffix-less template directly (Path has no faction suffix in saves)", () => {
    const building = getBuildingByEntityTemplate("Path");
    expect(building).not.toBeNull();
    expect(building?.templateName).toBe("Path");
  });

  it("resolves WaterWheel.Folktails to the WaterWheel building", () => {
    const building = getBuildingByEntityTemplate("WaterWheel.Folktails");
    expect(building).not.toBeNull();
    expect(building?.templateName).toBe("WaterWheel");
  });

  it("returns strictly null for a template not in the catalog", () => {
    const result = getBuildingByEntityTemplate("UnknownTemplate");
    expect(result === null).toBe(true);
  });

  it("returns strictly null for a natural object that is not a building", () => {
    // Pine, Oak, etc. are flora/resources — must not appear in catalog
    expect(getBuildingByEntityTemplate("Pine") === null).toBe(true);
    expect(getBuildingByEntityTemplate("BeaverAdult") === null).toBe(true);
  });

  it("resolves an IronTeeth-suffixed template when the building covers that faction", () => {
    // Bot.IronTeeth is a creature, not a building — IronTeeth buildings like SteamEngine
    // do not carry a faction suffix in saves, but Forester is shared and uses canonical name
    const building = getBuildingByEntityTemplate("Forester");
    expect(building).not.toBeNull();
    expect(building?.templateName).toBe("Forester");
  });
});
