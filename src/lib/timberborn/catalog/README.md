# Timberborn Catalog v0

Template catalog for buildings, goods, and recipes. Covers both factions (Folktails and Iron Teeth).

## Canonical IDs vs. save TemplateNames (Timberborn 1.0)

Timberborn 1.0 appends a faction suffix to most building `TemplateName` values in the save file
(e.g. `Lodge.Folktails`, `WaterWheel.Folktails`). A few templates have no suffix at all in the
save (e.g. `Path`, `TerrainBlock`).

The catalog stores **canonical short IDs without the faction suffix** (e.g. `Lodge`, `WaterWheel`,
`Path`). This keeps the catalog faction-agnostic when a building is shared and avoids duplicating
entries.

To resolve a raw save `TemplateName` to a catalog `Building`, use:

```ts
import { getBuildingByEntityTemplate } from "@/lib/timberborn/catalog";

getBuildingByEntityTemplate("Lodge.Folktails");  // → Building { templateName: "Lodge", … }
getBuildingByEntityTemplate("Path");             // → Building { templateName: "Path", … }
getBuildingByEntityTemplate("UnknownMod");       // → null
```

Do **not** call `getBuilding("Lodge.Folktails")` directly when processing save entities — it will
return `null` because the map key is `"Lodge"`, not `"Lodge.Folktails"`.
The `getBuilding` helper is for internal lookups where you already hold a canonical ID.

## Source

All data in this catalog was hand-curated from timberborn.wiki.gg and the Mechanistry modding wiki.
The canonical source document is:

`beaverscan-core/docs/templates-source.md` — generated on 2026-05-13 by the architect agent.

Every `TemplateName`, `Good.id`, and numeric value in the JSON files is a hypothesis until confirmed
against a real Timberborn 1.0 save fixture. See the "Known gaps v0" section below.

## Schema

### Good

```ts
interface Good {
  id: string;           // PascalCase. Hypothesis; confirm against fixture.
  category: "raw" | "ingredient" | "food" | "material" | "fluid" | "science";
}
```

### Building

```ts
interface Building {
  templateName: string;                                       // PascalCase. Hypothesis; confirm against fixture.
  category: "housing" | "food" | "water" | "wood" | "industry" | "power" | "logistics" | "science" | "other";
  factions: Array<"Folktails" | "IronTeeth">;                // Both entries = shared building.
  workers: number | null;                                     // null = TODO; not in source data.
  powerHp: number | null;                                     // Hamsterpower. null = TODO or N/A.
  buildCost: Array<{ goodId: string; amount: number }> | null; // null = TODO.
  scienceCost: number | null;                                 // null = TODO. 0 = explicitly free.
}
```

### Recipe

```ts
interface Recipe {
  id: string;                                   // Convention: "<BuildingTemplateName>.<OutputGoodId>". Hypothesis.
  buildingTemplateName: string;
  inputs: Array<{ goodId: string; amount: number }>;  // Empty array for extraction buildings (LumberjackFlag, Mine).
  outputs: Array<{ goodId: string; amount: number }>;
  cycleHours: number | null;                    // null = TODO or not a discrete cycle (e.g. TappersShack).
}
```

## displayName / i18n TODO

i18n (next-intl) is not yet mounted. The `messages/en.json` and `messages/es.json` files are
currently empty objects.

Human-readable display names for goods and buildings exist only in `docs/templates-source.md` as
reference. They are intentionally absent from `goods.json`, `buildings.json`, and any TypeScript code.

When i18n is mounted, display names must be added to `messages/{locale}.json` under the following
namespaces:

- Buildings: `catalog.buildings.<TemplateName>` (e.g. `catalog.buildings.LumberMill`)
- Goods: `catalog.goods.<GoodId>` (e.g. `catalog.goods.WheatFlour`)

At that point, run `/add-translation` for each new key and `/sync-translations` before committing.

## Known gaps v0

The following items are NOT resolved and must NOT be closed in v0:

> **A-NEW-6 (fixed domain-side):** Recipes with `cycleHours: null` (e.g. `Fermenter`,
> `TappersShack`, `IndustrialLumberMill`) do NOT generate production balance rows in the
> domain output. The entry is suppressed at source in `compute-balance.ts` to avoid
> phantom zero-activity rows in the UI. When catalog v1 fills in the real `cycleHours`
> for these buildings, their entries will reappear automatically without any UI change.

1. **TemplateName exact casing** — Most building template names have been confirmed against real
   Timberborn 1.0 `.timber` save fixtures. Known fix applied: `EfficientFarmhouse` → `EfficientFarmHouse`
   (Timberborn 1.0 uses capital H, confirmed in save). Unconfirmed names are noted per building.
   Example still unconfirmed: `IndustrialLumberMill` (IronTeeth faction, no fixture available).

2. **Good.id exact casing** — Same caveat. The wiki text is inconsistent on singular vs. plural
   (e.g. "Potato" vs "Potatoes", "Mushroom" vs "Mushrooms"). The in-save id is what matters.

3. **Recipe id shape** — The `<BuildingTemplate>.<OutputGoodId>` convention is a hypothesis.
   The real save may use a flat counter, a Mechanistry blueprint path, or another scheme.

4. **Output ranges simplified to minimum** — The following recipes have ranged outputs in the source
   data. v0 uses the conservative minimum:
   - `IndustrialLumberMill.Plank`: 0.63 used (range: 0.63-1)
   - `Fermenter.FermentedCassava`: 2 used (range: 2-10)
   - `Fermenter.FermentedSoybeans`: 3 used (range: 3-20)
   - `Fermenter.FermentedMushrooms`: 2 used (range: 2-16)
   - `LumberjackFlag.Log`: 1 used (range: 1-8 per species)
   - `TappersShack.PineResin`: 20 used (range: 20-22 per 16 working hours)

5. **SteamEngine power recipe excluded** — The Steam Engine converts goods (Log + Water) into
   Hamsterpower, which is not a catalog good. No recipe entry exists for it in v0. This needs a
   dedicated representation (possibly a `powerOutput` field on Building) confirmed against fixture.

6. **Stub buildings with many nulls** — The following buildings are present for catalog completeness
   but have most fields as `null` due to missing source data. They should be fleshed out in v1:
   AquaticFarmhouse, Beehive, WoodWorkshop, LargeWaterPump, BadwaterRig, OilPress, FoodFactory,
   DeepBadwaterPump, BadwaterDischarge, LargeWaterWheel, Numbercruncher, BreedingPod,
   AdvancedBreedingPod, DecontaminationPod, DoubleShower, LargeIndustrialPile, TubewaySystem,
   VerticalTubeway, ChargingStation, ControlTower, BotAssembler, BotPartFactory.

7. **Missing v0 buildings** — The following buildings appear in the source as explicitly deferred
   to catalog v1 (wiki data not fetched in the 2026-05-13 pass):
   Gravity Battery, Scavenger Flag, Gatherer Flag, Refinery, Centrifuge, Explosives Factory,
   Grease Factory, Paper Mill, Printing Press, Coffee Brewery, Herbalist, Dirt Excavator,
   Zipline Station, Underground Pile.

8. **Faction assignment of shared buildings** — Whether Forester, Smelter, GearWorkshop, and
   TappersShack are truly available to both factions is based on the wiki asterisk annotation in the
   source document. Must be confirmed against real save data.
