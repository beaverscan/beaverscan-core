// TODO: verify against real 1.0 fixture — TemplateName and Good.Id casing are hypotheses
// derived from wiki + Mechanistry blueprint path conventions. See docs/templates-source.md §6.

import goodsData from "./goods.json";
import buildingsData from "./buildings.json";
import recipesData from "./recipes.json";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type GoodCategory = "raw" | "ingredient" | "food" | "material" | "fluid" | "science";

export interface Good {
  id: string;
  category: GoodCategory;
}

export type BuildingCategory =
  | "housing"
  | "food"
  | "water"
  | "wood"
  | "industry"
  | "power"
  | "logistics"
  | "science"
  | "other";

export type Faction = "Folktails" | "IronTeeth";

export interface BuildCostEntry {
  goodId: string;
  amount: number;
}

export interface Building {
  templateName: string;
  category: BuildingCategory;
  factions: Faction[];
  workers: number | null;
  // Output in Hamsterpower for generator buildings; consumed hp for consumer buildings.
  // null when the value was not available in the source dataset.
  powerHp: number | null;
  buildCost: BuildCostEntry[] | null;
  scienceCost: number | null;
}

export interface GoodAmount {
  goodId: string;
  amount: number;
}

export interface Recipe {
  id: string;
  buildingTemplateName: string;
  inputs: GoodAmount[];
  outputs: GoodAmount[];
  cycleHours: number | null;
}

// ---------------------------------------------------------------------------
// Runtime narrowing — JSON imports widen string literals to `string`, so we
// use explicit type guard mappers rather than `satisfies` (which cannot
// re-narrow string → union literals after JSON import widening).
// ---------------------------------------------------------------------------

const GOOD_CATEGORIES: readonly GoodCategory[] = [
  "raw",
  "ingredient",
  "food",
  "material",
  "fluid",
  "science",
];

const BUILDING_CATEGORIES: readonly BuildingCategory[] = [
  "housing",
  "food",
  "water",
  "wood",
  "industry",
  "power",
  "logistics",
  "science",
  "other",
];

const FACTIONS: readonly Faction[] = ["Folktails", "IronTeeth"];

function assertGoodCategory(v: string): GoodCategory {
  if ((GOOD_CATEGORIES as readonly string[]).includes(v)) return v as GoodCategory;
  throw new Error(`Unknown GoodCategory in catalog JSON: "${v}"`);
}

function assertBuildingCategory(v: string): BuildingCategory {
  if ((BUILDING_CATEGORIES as readonly string[]).includes(v)) return v as BuildingCategory;
  throw new Error(`Unknown BuildingCategory in catalog JSON: "${v}"`);
}

function assertFaction(v: string): Faction {
  if ((FACTIONS as readonly string[]).includes(v)) return v as Faction;
  throw new Error(`Unknown Faction in catalog JSON: "${v}"`);
}

// reason: JSON import types are widened; we map and narrow explicitly here
// rather than using `as` casts throughout.
function mapGood(raw: (typeof goodsData)[number]): Good {
  return {
    id: raw.id,
    category: assertGoodCategory(raw.category),
  };
}

function mapBuilding(raw: (typeof buildingsData)[number]): Building {
  return {
    templateName: raw.templateName,
    category: assertBuildingCategory(raw.category),
    factions: raw.factions.map(assertFaction),
    workers: raw.workers,
    powerHp: raw.powerHp,
    buildCost: raw.buildCost,
    scienceCost: raw.scienceCost,
  };
}

function mapRecipe(raw: (typeof recipesData)[number]): Recipe {
  return {
    id: raw.id,
    buildingTemplateName: raw.buildingTemplateName,
    inputs: raw.inputs,
    outputs: raw.outputs,
    cycleHours: raw.cycleHours,
  };
}

export const ALL_GOODS: readonly Good[] = goodsData.map(mapGood);
export const ALL_BUILDINGS: readonly Building[] = buildingsData.map(mapBuilding);
export const ALL_RECIPES: readonly Recipe[] = recipesData.map(mapRecipe);

// ---------------------------------------------------------------------------
// O(1) lookup indexes — built once at module load time
// ---------------------------------------------------------------------------

const goodsById = new Map<string, Good>(ALL_GOODS.map((g) => [g.id, g]));
const buildingsByTemplateName = new Map<string, Building>(
  ALL_BUILDINGS.map((b) => [b.templateName, b])
);
const recipesById = new Map<string, Recipe>(ALL_RECIPES.map((r) => [r.id, r]));

// ---------------------------------------------------------------------------
// Public helpers
// ---------------------------------------------------------------------------

export function getGood(id: string): Good | null {
  return goodsById.get(id) ?? null;
}

export function getBuilding(templateName: string): Building | null {
  return buildingsByTemplateName.get(templateName) ?? null;
}

export function getRecipe(id: string): Recipe | null {
  return recipesById.get(id) ?? null;
}

export function listBuildingsByCategory(cat: BuildingCategory): readonly Building[] {
  return ALL_BUILDINGS.filter((b) => b.category === cat);
}

export function listRecipesForBuilding(templateName: string): readonly Recipe[] {
  return ALL_RECIPES.filter((r) => r.buildingTemplateName === templateName);
}

export function listGoodsByCategory(cat: GoodCategory): readonly Good[] {
  return ALL_GOODS.filter((g) => g.category === cat);
}

// ---------------------------------------------------------------------------
// Catalog integrity check — call from tests, not on module load
// ---------------------------------------------------------------------------

export interface IntegrityViolation {
  kind:
    | "duplicate_good_id"
    | "duplicate_building_template"
    | "duplicate_recipe_id"
    | "recipe_unknown_building"
    | "recipe_unknown_good"
    | "build_cost_unknown_good";
  detail: string;
}

export function assertCatalogIntegrity(): IntegrityViolation[] {
  const violations: IntegrityViolation[] = [];

  // 1) Unique IDs within each list
  const goodIds = new Set<string>();
  for (const g of ALL_GOODS) {
    if (goodIds.has(g.id)) {
      violations.push({ kind: "duplicate_good_id", detail: g.id });
    }
    goodIds.add(g.id);
  }

  const buildingNames = new Set<string>();
  for (const b of ALL_BUILDINGS) {
    if (buildingNames.has(b.templateName)) {
      violations.push({ kind: "duplicate_building_template", detail: b.templateName });
    }
    buildingNames.add(b.templateName);
  }

  const recipeIds = new Set<string>();
  for (const r of ALL_RECIPES) {
    if (recipeIds.has(r.id)) {
      violations.push({ kind: "duplicate_recipe_id", detail: r.id });
    }
    recipeIds.add(r.id);
  }

  // 2) recipe.buildingTemplateName must exist in ALL_BUILDINGS
  for (const r of ALL_RECIPES) {
    if (!buildingsByTemplateName.has(r.buildingTemplateName)) {
      violations.push({
        kind: "recipe_unknown_building",
        detail: `recipe ${r.id} references unknown building ${r.buildingTemplateName}`,
      });
    }
  }

  // 3) recipe inputs/outputs goodId must exist in ALL_GOODS
  for (const r of ALL_RECIPES) {
    for (const entry of [...r.inputs, ...r.outputs]) {
      if (!goodsById.has(entry.goodId)) {
        violations.push({
          kind: "recipe_unknown_good",
          detail: `recipe ${r.id} references unknown good ${entry.goodId}`,
        });
      }
    }
  }

  // 4) buildCost goodId must exist in ALL_GOODS
  for (const b of ALL_BUILDINGS) {
    if (b.buildCost === null) continue;
    for (const entry of b.buildCost) {
      if (!goodsById.has(entry.goodId)) {
        violations.push({
          kind: "build_cost_unknown_good",
          detail: `building ${b.templateName} build cost references unknown good ${entry.goodId}`,
        });
      }
    }
  }

  return violations;
}
