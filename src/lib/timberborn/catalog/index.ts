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

/**
 * Resolves a recipe for a specific building+recipe combination from a Timberborn 1.0 save.
 *
 * In 1.0 saves, building templates have a faction suffix (e.g. "Grill.Folktails") and
 * the Manufactory component stores a short recipe ID (e.g. "GrilledPotato").
 * The catalog stores recipe IDs in the form "<BuildingTemplate>.<RecipeName>" (e.g. "Grill.GrilledPotato").
 *
 * Resolution strategy (first match wins):
 *   1. Strip ".Folktails" or ".IronTeeth" from buildingTemplate.
 *   2. Construct "<stripped>.<saveRecipeId>" and do an exact lookup in recipesById.
 *   3. Fallback: exact match on saveRecipeId alone (handles cases where the recipe ID
 *      already contains the building prefix, e.g. "Bakery.Bread" stored directly).
 *   4. Fallback: find any recipe whose id ends with ".<saveRecipeId>" AND whose
 *      buildingTemplateName matches the stripped template (handles multi-recipe buildings).
 *
 * Returns null when nothing matches (unrecognized recipe or building).
 *
 * @example
 *   resolveRecipeForBuilding("Grill.Folktails", "GrilledPotato")
 *   // → Recipe { id: "Grill.GrilledPotato", ... }
 *
 *   resolveRecipeForBuilding("Bakery.Folktails", "Bread")
 *   // → Recipe { id: "Bakery.Bread", ... }
 */
export function resolveRecipeForBuilding(
  buildingTemplate: string,
  saveRecipeId: string
): Recipe | null {
  // Step 1: strip faction suffix
  const stripped = buildingTemplate.replace(/\.(Folktails|IronTeeth)$/, "");

  // Step 2: empty saveRecipeId fallback — single-recipe buildings (WaterPump, GearWorkshop,
  // LumberMill, etc.) carry an implicit recipe and store nothing in Manufactory.CurrentRecipe.
  // When the catalog has exactly one recipe for the stripped building name, treat that as
  // the implicit recipe. Returns null when there are zero or multiple matches (ambiguous).
  if (saveRecipeId === "") {
    const candidates = ALL_RECIPES.filter((r) => r.buildingTemplateName === stripped);
    if (candidates.length === 1) return candidates[0];
    return null;
  }

  // Step 3: canonical "<Building>.<RecipeId>" lookup
  const canonical = `${stripped}.${saveRecipeId}`;
  const direct = recipesById.get(canonical);
  if (direct !== undefined) return direct;

  // Step 4: exact lookup by saveRecipeId (in case the save already stores the full ID)
  const byId = recipesById.get(saveRecipeId);
  if (byId !== undefined) return byId;

  // Step 5: suffix match filtered by building template
  const suffix = `.${saveRecipeId}`;
  for (const recipe of ALL_RECIPES) {
    if (recipe.id.endsWith(suffix) && recipe.buildingTemplateName === stripped) {
      return recipe;
    }
  }

  return null;
}

/**
 * Resolves a raw TemplateName from a Timberborn 1.0 save to a catalog Building.
 *
 * Timberborn 1.0 appends a faction suffix to most building templates in the save
 * (e.g. "Lodge.Folktails", "WaterWheel.Folktails"). The catalog stores canonical
 * short IDs without the suffix (e.g. "Lodge", "WaterWheel"). A small number of
 * templates have no suffix at all in the save (e.g. "Path", "TerrainBlock") and
 * are also stored without suffix.
 *
 * Resolution strategy (in order):
 *   1. Exact match — handles suffix-less templates ("Path", "TerrainBlock") and
 *      any future templates that may already be stored with their full name.
 *   2. Strip ".Folktails" or ".IronTeeth" suffix, then retry exact match.
 *   3. Return null if still unresolved (UnknownModContent or natural object).
 *
 * @example
 *   getBuildingByEntityTemplate("Lodge.Folktails")  // → Building { templateName: "Lodge", … }
 *   getBuildingByEntityTemplate("Path")             // → Building { templateName: "Path", … }
 *   getBuildingByEntityTemplate("UnknownTemplate")  // → null
 */
export function getBuildingByEntityTemplate(template: string): Building | null {
  const direct = buildingsByTemplateName.get(template);
  if (direct) return direct;
  const stripped = template.replace(/\.(Folktails|IronTeeth)$/, "");
  return buildingsByTemplateName.get(stripped) ?? null;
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
