# Catalogue v0 — Source Dataset

> Status: DRAFT. Hand-curated from timberborn.wiki.gg and the Mechanistry modding wiki (Blueprints page) on 2026-05-13.
> Real fixture confirmation: NONE. Every `TemplateName` and `Good.Id` below is a HYPOTHESIS until matched against a real 1.0 save.
>
> Naming convention assumption (derived from Mechanistry blueprint file paths like
> `Buildings/Food/Bakery/Bakery.Folktails.Model` and `Goods/Good.Log.blueprint.json`):
> - Building `TemplateName` = PascalCase of the human name with spaces removed
>   (e.g. "Industrial Lumber Mill" → `IndustrialLumberMill`).
> - Good `Id` = PascalCase of the human name with spaces removed
>   (e.g. "Scrap Metal" → `ScrapMetal`, "Cattail Flour" → `CattailFlour`).
> - Recipe `Id` = `<BuildingTemplate>.<OutputGoodId>` (parser-engineer may adjust).
>
> All four naming rules above are marked `// TODO: verify against real 1.0 fixture`
> in the catalog code.

---

## 1. Goods (from wiki Goods page, complete)

Categories used by the catalog: `raw` (extracted), `ingredient` (intermediate), `food`, `material` (refined for construction or industry), `fluid`, `science`.

| Hypothesis Id | Display name (en) | Category | Notes |
|---|---|---|---|
| Log | Log | raw | base resource |
| Plank | Plank | material | from Lumber Mill / Industrial Lumber Mill |
| TreatedPlank | Treated Plank | material | from Wood Workshop, uses Pine Resin |
| Gear | Gear | material | from Gear Workshop |
| MetalBlock | Metal Block | material | from Smelter |
| ScrapMetal | Scrap Metal | raw | from Scavenger Flag / Mine / Efficient Mine |
| MetalParts | Metal Parts | material | from Metalsmith |
| PineResin | Pine Resin | raw | from Tapper's Shack |
| Paper | Paper | material | from Paper Mill |
| PunchCards | Punch Cards | material | from Printing Press |
| Books | Books | material | from Printing Press |
| Science | Science | science | abstract |
| Water | Water | fluid | from Water Pump / Deep Water Pump |
| Badwater | Badwater | fluid | from Badwater Pump / Badwater Rig / Deep Badwater Pump |
| Biofuel | Biofuel | material | from Refinery |
| Catalyst | Catalyst | material | from Refinery |
| Extract | Extract | ingredient | from Centrifuge |
| Explosives | Explosives | material | from Explosives Factory |
| Fireworks | Fireworks | material | from Explosives Factory |
| Grease | Grease | material | from Grease Factory |
| Antidotes | Antidotes | material | from Herbalist |
| Coffee | Coffee | food | from Coffee Brewery |
| Dandelions | Dandelions | raw | from Gatherer Flag |
| Berries | Berries | food | from Gatherer Flag |
| Chestnuts | Chestnuts | ingredient | from Gatherer Flag |
| MangroveFruits | Mangrove Fruits | food | from Gatherer Flag |
| CoffeeBeans | Coffee Beans | ingredient | from Gatherer Flag |
| MapleSyrup | Maple Syrup | ingredient | from Tapper's Shack |
| Dirt | Dirt | material | from Dirt Excavator |
| BotHead | Bot Head | material | from Bot Part Factory |
| BotChassis | Bot Chassis | material | from Bot Part Factory |
| BotLimbs | Bot Limbs | material | from Bot Part Factory |
| Bot | Bot | material | from Bot Assembler |
| Wheat | Wheat | ingredient | grown at Efficient Farmhouse |
| WheatFlour | Wheat Flour | ingredient | from Gristmill |
| Cassava | Cassava | ingredient | grown at Farmhouse (Iron Teeth) |
| Soybeans | Soybeans | ingredient | grown at Farmhouse (Iron Teeth) |
| CanolaSeeds | Canola Seeds | ingredient | grown at Farmhouse (Iron Teeth) |
| CanolaOil | Canola Oil | ingredient | from Oil Press |
| Corn | Corn | ingredient | grown at Farmhouse (Iron Teeth) |
| Eggplants | Eggplants | ingredient | grown at Farmhouse (Iron Teeth) |
| Mushrooms | Mushrooms | ingredient | from Hydroponic Garden |
| Algae | Algae | ingredient | from Hydroponic Garden |
| Spadderdock | Spadderdock | ingredient | from Aquatic Farmhouse |
| CattailRoots | Cattail Roots | ingredient | from Aquatic Farmhouse |
| CattailFlour | Cattail Flour | ingredient | from Gristmill |
| Potatoes | Potatoes | ingredient | from Efficient Farmhouse |
| Kohlrabies | Kohlrabies | food | from Farmhouse (Iron Teeth) |
| Carrots | Carrots | food | from Efficient Farmhouse |
| SunflowerSeeds | Sunflower Seeds | food | from Efficient Farmhouse |
| Bread | Bread | food | from Bakery |
| CattailCrackers | Cattail Crackers | food | from Bakery |
| MaplePastries | Maple Pastries | food | from Bakery |
| GrilledPotatoes | Grilled Potatoes | food | from Grill |
| GrilledChestnuts | Grilled Chestnuts | food | from Grill |
| GrilledSpadderdock | Grilled Spadderdock | food | from Grill |
| FermentedCassava | Fermented Cassava | food | from Fermenter |
| FermentedSoybeans | Fermented Soybeans | food | from Fermenter |
| FermentedMushrooms | Fermented Mushrooms | food | from Fermenter |
| AlgaeRations | Algae Rations | food | from Food Factory |
| CornRations | Corn Rations | food | from Food Factory |
| EggplantRations | Eggplant Rations | food | from Food Factory |

---

## 2. Buildings (Folktails)

Power unit: `hp` = Hamsterpower (in-game unit). Cycle time in hours unless stated.

### Housing

| TemplateName (hyp.) | Display | Category | Workers | Capacity | Build cost | Science | Notes |
|---|---|---|---|---|---|---|---|
| Lodge | Lodge | housing | 0 | 3 | 12 Log | 0 | base housing |
| DoubleLodge | Double Lodge | housing | 0 | 6 | 20 Log | 150 | |
| TripleLodge | Triple Lodge | housing | 0 | 9 | 35 Log | 250 | |

### Food production

| TemplateName (hyp.) | Display | Workers | Build cost | Power | Science | Recipes |
|---|---|---|---|---|---|---|
| EfficientFarmhouse | Efficient Farmhouse | 3 | 25 Log | 0 hp | 500 (bot) | grows Wheat / Potatoes / Carrots / Sunflower Seeds; cycle hours TODO |
| AquaticFarmhouse | Aquatic Farmhouse | TODO | TODO | TODO | TODO | grows Spadderdock / Cattail Roots; TODO cycles |
| Bakery | Bakery | 1 | TODO | TODO | TODO | Bread: 1 WheatFlour + 0.1 Log → 5 Bread (1h); Cattail Cracker: 1 CattailFlour + 0.1 Log → 4 CattailCrackers (0.5h); Maple Pastry: 1 WheatFlour + 1 MapleSyrup + 0.1 Log → 3 MaplePastries (1.5h) |
| Grill | Grill | 1 | 25 Log | transmits power | TODO | Grilled Potato: 1 Potatoes + 0.1 Log → 4 GrilledPotatoes (0.52h); Grilled Chestnut: 1 Chestnuts + 0.1 Log → 2 GrilledChestnuts (0.33h); Grilled Spadderdock: 1 Spadderdock + 0.1 Log → 3 GrilledSpadderdock (0.4h) |
| Gristmill | Gristmill | 1 | TODO | 60 hp | TODO | Wheat → Wheat Flour: 1 Wheat → 1 WheatFlour (0.5h); Cattail Flour: 1 CattailRoots → 1 CattailFlour (0.25h) |
| Beehive | Beehive | TODO | TODO | TODO | TODO | honey production; TODO |

### Water

| TemplateName (hyp.) | Display | Workers | Build cost | Max depth | Power | Output | Science |
|---|---|---|---|---|---|---|---|
| WaterPump | Water Pump | TODO | 12 Log | 2 | TODO | water; rate TODO | 0 |
| LargeWaterPump | Large Water Pump | TODO | TODO | TODO | TODO | TODO | TODO |
| BadwaterRig | Badwater Rig | TODO | TODO | TODO | TODO | badwater; TODO | TODO |

### Wood / forestry

| TemplateName (hyp.) | Display | Workers | Build cost | Power | Science | Output |
|---|---|---|---|---|---|---|
| LumberjackFlag | Lumberjack Flag | 1 | TODO | 0 hp | 0 | Logs (1–8 per tree depending on species; ~1.2h per tree) |
| Forester | Forester | 1 | 10 Log + 7 Plank | 0 hp | 30 (500 bot) | plants/replants trees |
| LumberMill | Lumber Mill | 1 | TODO | 50 hp | 0 | 1 Log → 1 Plank (1.3h) |
| WoodWorkshop | Wood Workshop | TODO | TODO | TODO | TODO | makes Treated Planks; recipe TODO |

### Industry

| TemplateName (hyp.) | Display | Workers | Build cost | Power | Science | Recipe |
|---|---|---|---|---|---|---|
| Smelter | Smelter | 1 | TODO | 200 hp | 300 (1000 bot) | 2 ScrapMetal + 0.2 Log → 1 MetalBlock (2h) |
| GearWorkshop | Gear Workshop | 1 | TODO | 120 hp | 100 (1000 bot) | 1 Plank → 1 Gear (3h) |
| TappersShack | Tapper's Shack | 1 | 20 Log + 20 Plank + 10 Gear | 0 | 500 (750 bot) | ~20–22 PineResin per 16 working hours |
| Mine | Mine | 10 | 250 Log + 350 Gear + 200 TreatedPlank | TODO | 4000 | 5 ScrapMetal (1.8h) |

### Power

| TemplateName (hyp.) | Display | Workers | Build cost | Output | Science |
|---|---|---|---|---|---|
| PowerWheel | Power Wheel | 1 (beaver only) | 20 Log | 50 hp base (up to 85 with movement speed) | 0 |
| WaterWheel | Water Wheel | 0 | 50 Log | 270 hp/m^3/s of water flow | 0 |
| WindTurbine | Wind Turbine | 0 | 20 Log + 20 Plank | up to 150 hp | 120 |

> Missing from v0 because wiki data not fetched: Gravity Battery, Scavenger Flag, Gatherer Flag, Refinery, Centrifuge, Explosives Factory, Grease Factory, Paper Mill, Printing Press, Coffee Brewery, Herbalist, Dirt Excavator, Zipline Station, Underground Pile. Marked as `// TODO: add in catalog v1` so the catalog grows monotonically.

---

## 3. Buildings (Iron Teeth)

### Housing

| TemplateName (hyp.) | Display | Workers | Capacity | Build cost | Science |
|---|---|---|---|---|---|
| Rowhouse | Rowhouse | 0 | 5 | 20 Log | 180 |

### Food production

| TemplateName (hyp.) | Display | Workers | Build cost | Power | Science | Recipes |
|---|---|---|---|---|---|---|
| Farmhouse | Farmhouse | 2 | 20 Log | 0 | 500 | grows Kohlrabies / Cassava / CanolaSeeds / Soybeans / Corn / Eggplants; maturation 3–12 in-game days (per-crop TODO) |
| HydroponicGarden | Hydroponic Garden | 1 | 20 Plank + 10 Gear + 5 MetalParts | 0 | 200 (750 bot) | Mushrooms: 40 Water → 45 Mushrooms (192h); Algae: 60 Water → 70 Algae (288h) |
| Fermenter | Fermenter | 1 | 25 Log | 50 hp | TODO | Fermented Cassava: 4 Cassava → 2–10 FermentedCassava (h TODO); Fermented Soybeans: 6 Soybeans + 1 CanolaOil → 3–20 FermentedSoybeans; Fermented Mushrooms: 4 Mushrooms → 2–16 FermentedMushrooms |
| OilPress | Oil Press | TODO | TODO | TODO | TODO | CanolaSeeds → CanolaOil; TODO |
| FoodFactory | Food Factory | TODO | TODO | TODO | TODO | Algae/Corn/Eggplants → Rations; TODO |

### Water

| TemplateName (hyp.) | Display | Workers | Build cost | Max depth | Power | Output | Science |
|---|---|---|---|---|---|---|---|
| DeepWaterPump | Deep Water Pump | 1 | 12 Log | 6 | TODO | water; rate TODO (storage 15) | 0 |
| DeepBadwaterPump | Deep Badwater Pump | TODO | TODO | TODO | TODO | badwater; TODO | TODO |
| BadwaterDischarge | Badwater Discharge | TODO | TODO | TODO | TODO | drains badwater | TODO |

### Wood / forestry

| TemplateName (hyp.) | Display | Workers | Build cost | Power | Science | Output |
|---|---|---|---|---|---|---|
| IndustrialLumberMill | Industrial Lumber Mill | 2 | TODO | 75 hp | 0 | 1 Log → 0.63–1 Plank (rate TODO) |

### Industry

| TemplateName (hyp.) | Display | Workers | Build cost | Power | Science | Recipe |
|---|---|---|---|---|---|---|
| Metalsmith | Metalsmith | 1 | 30 Plank + 10 ScrapMetal | 0 | 150 (1000 bot) | 1 ScrapMetal + 0.2 Log → 1 MetalParts (3h) |
| Numbercruncher | Numbercruncher | TODO | TODO | TODO (power → science) | TODO | converts power to Science; TODO |

### Power

| TemplateName (hyp.) | Display | Workers | Build cost | Output | Science |
|---|---|---|---|---|---|
| LargePowerWheel | Large Power Wheel | 4 (beavers) | 50 Log | 300 hp base (up to 510 with speed) | 0 |
| LargeWaterWheel | Large Water Wheel | 0 | TODO | TODO; uses badwater flow | TODO |
| SteamEngine | Steam Engine | hauler-fed | 20 Log + 25 Gear + 40 MetalParts | 400 hp (consumes 0.1 Log/h + 0.3 Water/h) | 400 |

### Other Iron Teeth (referenced but not detailed)

| TemplateName (hyp.) | Display | Notes |
|---|---|---|
| BreedingPod | Breeding Pod | controls reproduction; TODO |
| AdvancedBreedingPod | Advanced Breeding Pod | TODO |
| DecontaminationPod | Decontamination Pod | TODO |
| DoubleShower | Double Shower | TODO |
| LargeIndustrialPile | Large Industrial Pile | storage; TODO |
| TubewaySystem | Tubeway System | transport; TODO |
| VerticalTubeway | Vertical Tubeway | transport; TODO |
| ChargingStation | Charging Station | bots; TODO |
| ControlTower | Control Tower | bots; TODO |
| BotAssembler | Bot Assembler | produces Bot; TODO |
| BotPartFactory | Bot Part Factory | produces Bot Head/Chassis/Limbs; TODO |

---

## 4. Recipe summary (consolidated)

Recipe.Id hypothesis: `<BuildingTemplate>.<OutputGoodId>` (parser-engineer can switch to a flat numeric id if conflict).

| Recipe.Id (hyp.) | Building | Inputs (good × amount) | Outputs (good × amount) | Hours |
|---|---|---|---|---|
| LumberMill.Plank | LumberMill | Log×1 | Plank×1 | 1.3 |
| IndustrialLumberMill.Plank | IndustrialLumberMill | Log×1 | Plank×0.63–1 (TODO) | TODO |
| GearWorkshop.Gear | GearWorkshop | Plank×1 | Gear×1 | 3 |
| Smelter.MetalBlock | Smelter | ScrapMetal×2, Log×0.2 | MetalBlock×1 | 2 |
| Metalsmith.MetalParts | Metalsmith | ScrapMetal×1, Log×0.2 | MetalParts×1 | 3 |
| Gristmill.WheatFlour | Gristmill | Wheat×1 | WheatFlour×1 | 0.5 |
| Gristmill.CattailFlour | Gristmill | CattailRoots×1 | CattailFlour×1 | 0.25 |
| Bakery.Bread | Bakery | WheatFlour×1, Log×0.1 | Bread×5 | 1.0 |
| Bakery.CattailCrackers | Bakery | CattailFlour×1, Log×0.1 | CattailCrackers×4 | 0.5 |
| Bakery.MaplePastries | Bakery | WheatFlour×1, MapleSyrup×1, Log×0.1 | MaplePastries×3 | 1.5 |
| Grill.GrilledPotatoes | Grill | Potatoes×1, Log×0.1 | GrilledPotatoes×4 | 0.52 |
| Grill.GrilledChestnuts | Grill | Chestnuts×1, Log×0.1 | GrilledChestnuts×2 | 0.33 |
| Grill.GrilledSpadderdock | Grill | Spadderdock×1, Log×0.1 | GrilledSpadderdock×3 | 0.4 |
| HydroponicGarden.Mushrooms | HydroponicGarden | Water×40 | Mushrooms×45 | 192 |
| HydroponicGarden.Algae | HydroponicGarden | Water×60 | Algae×70 | 288 |
| Fermenter.FermentedCassava | Fermenter | Cassava×4 | FermentedCassava×2–10 (TODO) | TODO |
| Fermenter.FermentedSoybeans | Fermenter | Soybeans×6, CanolaOil×1 | FermentedSoybeans×3–20 (TODO) | TODO |
| Fermenter.FermentedMushrooms | Fermenter | Mushrooms×4 | FermentedMushrooms×2–16 (TODO) | TODO |
| LumberjackFlag.Log | LumberjackFlag | (forest) | Log×1–8 per tree (Birch 1, Pine 2, Mangrove 2, Chestnut 4, Maple 6, Oak 8) | ~1.2 per tree |
| Mine.ScrapMetal | Mine | (deposit) | ScrapMetal×5 | 1.8 |
| TappersShack.PineResin | TappersShack | (mature tree) | PineResin×20–22 per 16 working hours | n/a |
| SteamEngine.Power | SteamEngine | Log×0.1/h, Water×0.3/h | 400 hp | continuous |

---

## 5. Coverage stats

| Axis | Folktails entries | Iron Teeth entries | Shared/non-specific |
|---|---|---|---|
| Housing | 3 (Lodge / Double / Triple) | 1 (Rowhouse) | 0 |
| Food production | 6 (EfficientFarmhouse, AquaticFarmhouse, Bakery, Grill, Gristmill, Beehive) | 5 (Farmhouse, HydroponicGarden, Fermenter, OilPress, FoodFactory) | 0 |
| Water | 3 (WaterPump, LargeWaterPump, BadwaterRig) | 3 (DeepWaterPump, DeepBadwaterPump, BadwaterDischarge) | 0 |
| Wood/forestry | 4 (LumberjackFlag, Forester*, LumberMill, WoodWorkshop) | 1 (IndustrialLumberMill) | Forester* shared |
| Industry | 4 (Smelter*, GearWorkshop*, TappersShack*, Mine) | 2 (Metalsmith, Numbercruncher) | Smelter / GearWorkshop / TappersShack shared |
| Power | 3 (PowerWheel, WaterWheel, WindTurbine) | 3 (LargePowerWheel, LargeWaterWheel, SteamEngine) | 0 |
| Other | — | 11 (mostly stubs with TODO) | — |

\* Indicates the building is non-faction-specific per the wiki. The catalog should expose a `factions: ("Folktails" | "IronTeeth")[]` array, not a single field.

Total v0 entries: ~50 buildings + 60 goods + ~22 named recipes.

---

## 6. Hard TODOs to confirm with real fixture (do NOT close in v0)

- `TemplateName` exact casing for every building.
- `Good.Id` exact casing for every good (singular vs plural: "Potato" vs "Potatoes", "Mushroom" vs "Mushrooms" — the wiki text is inconsistent, the in-save Id is what matters).
- Recipe `Id` shape (`<Building>.<Output>` vs flat counter vs canonical Mechanistry blueprint path).
- Whether a building is multi-recipe (Bakery / Grill / Gristmill / Fermenter / Hydroponic Garden) is represented as ONE entity with a `ProductionRecipeId` slot OR as one entity per recipe in the save.
- Whether `factions` on a shared building is encoded at template level or via a faction filter.
- Several stub entries above explicitly say `TODO: add in catalog v1` — the wiki has these but I did not fetch them in this pass.

---

## 7. Sources used

- timberborn.wiki.gg (Goods, Folktails, Iron Teeth, Lumber Mill, Industrial Lumber Mill, Lumberjack Flag, Water Pump, Bakery, Gristmill, Gear Workshop, Smelter, Power Wheel, Water Wheel, Wind Turbine, Large Power Wheel, Steam Engine, Farmhouse, Efficient Farmhouse, Hydroponic Garden, Rowhouse, Lodge, Double Lodge, Triple Lodge, Forester, Grill, Fermenter, Metalsmith, Tapper's Shack, Deep Water Pump, Mine), fetched 2026-05-13.
- github.com/mechanistry/timberborn-modding/wiki/Blueprints — confirmed `.blueprint.json` naming convention and the `Goods/Good.Log.blueprint.json` / `Buildings/Food/Bakery/Bakery.Folktails.Model` paths used as inspiration for the PascalCase Id hypothesis.

---

*Authored by `architect` on 2026-05-13 for the `parser-engineer` catalog v0 task.*
