# world.json — Schema Reference (Draft, Week 0)

> Status: DRAFT. Fields marked `TODO: verify` have not been confirmed against real fixtures.
> Real fixtures arrive in Week 1 from Steam Cloud. Update this document and remove TODOs as each field is confirmed.

---

## 1. The `.timber` archive

A `.timber` file is a standard **ZIP archive** (deflate compression). Known contents:

| Path inside ZIP | Description |
|---|---|
| `world.json` | Primary save data. Always present. Size: 5–80 MB uncompressed. |
| `Thumbnail.png` | Map thumbnail. Optional. Ignored by the parser. |

> Note: Mechanistry may add auxiliary files in future versions. The parser must tolerate unknown ZIP entries without failing.

Parsing flow:

```
.timber (ZIP) → fflate.unzipSync → world.json (string) → JSON.parse → WorldFile
```

---

## 2. Top-level shape of `world.json`

```ts
interface WorldFile {
  GameVersion: string;       // e.g. "0.6.8.0" — semver-like, not strict semver
  Singletons: Singletons;    // global service state
  Entities: Entity[];        // all in-world objects
  // TODO: verify — some saves may include a top-level "Timestamp" ISO string
  // TODO: verify — confirm exact key name for save creation date if it exists
}
```

### 2.1 GameVersion

String in `"major.minor.patch.revision"` format (e.g. `"0.6.8.0"`, `"0.7.0.0"`). Used by the parser to emit `incompatible_version` errors for saves outside the last 2 majors.

### 2.2 Singletons

Global service registry. Each key is a service name; the value is the service's serialized state. Saves from older versions may omit services introduced later — all fields on the `Singletons` type are therefore optional.

Known singletons table:

| Key | Purpose | Key fields |
|---|---|---|
| `DayNightCycle` | Current in-game time | `DayNumber`, `DayProgress` (0.0–1.0) |
| `PlayTime` | Cumulative play time | `PlayTime` (seconds, float) |
| `WeatherDurationService` | Drought/temperate cycle state | `CycleDayNumber`, `CycleLength`, `DroughtDuration`, `IsBadtide`, `IsDrought` |
| `MapSize` | Map grid dimensions | `X`, `Y` (integer, 4–256) |
| `TerrainMap` | Terrain elevation data | `Heights` (flat array, length = X * Y) |
| `WaterMap` | Water depth per tile | `WaterDepths` (flat array, same length as Heights) |
| `SettlementNameService` | Colony name | `SettlementName` (string, PII — strip on share) |
| `SoilMoistureSimulator` | Soil moisture per tile | `MoistureLevels` (flat array) |
| `ResourceContaminationMap` | Badwater contamination per tile | `ContaminationLevels` (flat array) |
| `PopulationService` | Live population counts | `NumberOfBeavers`, `NumberOfBots`, `NumberOfAdults`, `NumberOfChildren` |

> TODO: verify — confirm that `WeatherDurationService` is the exact singleton key name (vs `DroughtService` or similar).
> TODO: verify — confirm `IsBadtide` field presence and type (bool vs string).
> TODO: verify — confirm `SoilMoistureSimulator` key name.
> TODO: verify — confirm `ResourceContaminationMap` key name.
> TODO: verify — confirm `PopulationService` key name and field names.

### 2.3 Entities

Array of all in-world objects: buildings, beavers, bots, resources, flags, debris, etc.

```ts
interface Entity {
  Id: string;              // UUID v4 — stable within a save, not across saves
  TemplateName: string;    // e.g. "LumberjackFlag", "Beaver", "WaterWheel"
  Components: Record<string, unknown>;
}
```

Each entity declares which game components it carries via the `Components` map. The key is the component name (matches the C# class name in the game's source). The value is the component's serialized state.

Common components by category:

| Component key | Description | Key fields |
|---|---|---|
| `BlockObject` | Grid position and orientation | `Coordinates` (`{ X, Y, Z }`), `Orientation` (string: `"Cw0"`, `"Cw90"`, `"Cw180"`, `"Cw270"`) |
| `Buildable` | Construction state | `IsFinished` (bool) |
| `Inventory` | Item storage | `Storage` (array of `{ Good: { Id: string }, Amount: number }`) |
| `WorkplaceWorkers` | Worker slots | `DesiredWorkers` (int), `AssignedWorkers` (array of entity IDs) |
| `Manufactory` | Production building | `ProductionRecipeId` (string), `IsWorking` (bool) |
| `MechanicalNode` | Power network participant | `PowerInput` (float), `PowerOutput` (float) |
| `WaterSource` | Water generation | `SpecifiedStrength` (float) |
| `Dwelling` | Housing | `NumberOfSleepers` (int), `Sleepers` (array of entity IDs) |
| `BeaverAdult` / `BeaverChild` | Beaver demographic | `Age` (float, days), `WellbeingScore` (float) |
| `BotSpec` | Bot demographic | `Age`, `WellbeingScore` |
| `GoodStack` | Loose goods on ground | `Good: { Id: string }`, `Amount` (int) |

> TODO: verify — confirm `BlockObject` is the correct component name for grid position (vs `PositionableBlock`, `CoordinateBlock`, or similar).
> TODO: verify — confirm `Buildable.IsFinished` field name (vs `IsConstructed`, `Finished`).
> TODO: verify — confirm `Inventory.Storage` array shape, specifically the `Good` sub-object shape (`{ Id }` vs just a string).
> TODO: verify — confirm `WorkplaceWorkers` key name (vs `Workplace`, `Workers`).
> TODO: verify — confirm `Manufactory` key name and `ProductionRecipeId` field.
> TODO: verify — confirm `MechanicalNode` key name (vs `PoweredObject`, `Generator`, etc.).
> TODO: verify — confirm `Dwelling` key name and `Sleepers` field.
> TODO: verify — confirm `BeaverAdult` / `BeaverChild` component names for demographic data.
> TODO: verify — confirm `WellbeingScore` field name on beaver components.

---

## 3. Fixture locations

Real save fixtures (anonimized) live in:

```
tests/fixtures/saves/
```

See `tests/fixtures/saves/README.md` for the naming convention and the anonymization script.

The parser test suite (`tests/parser/`) imports these fixtures directly. Each fixture must exercise at least one code path through the parser.

---

## 4. Open questions

Fields and assumptions that require validation against real fixtures in Week 1:

- [ ] Confirm `GameVersion` format: hypothesis is `"major.minor.patch.revision"` (4 parts, dot-separated). May also be `"major.minor.patch"` (3 parts).
- [ ] Confirm top-level key for save timestamp: hypothesis is `Timestamp` (ISO 8601 string). May not exist.
- [ ] Confirm `WeatherDurationService` singleton key name (vs `DroughtService`, `ClimateService`, or similar).
- [ ] Confirm `WeatherDurationService.IsBadtide` exists and is a boolean.
- [ ] Confirm `WeatherDurationService.DroughtDuration` type: integer (days) vs float.
- [ ] Confirm `SoilMoistureSimulator` singleton key name.
- [ ] Confirm `ResourceContaminationMap` singleton key name.
- [ ] Confirm `PopulationService` singleton key name and exact field names.
- [ ] Confirm `TerrainMap.Heights` is a flat array of integers (row-major, X-first): hypothesis row-major, index = Y * mapX + X.
- [ ] Confirm `WaterMap.WaterDepths` field name and array ordering matches `Heights`.
- [ ] Confirm `BlockObject` is the correct component key for grid coordinates.
- [ ] Confirm `Buildable.IsFinished` field name.
- [ ] Confirm `Inventory.Storage` element shape: `{ Good: { Id: string }; Amount: number }` vs flat `{ GoodId: string; Amount: number }`.
- [ ] Confirm `WorkplaceWorkers` component key name.
- [ ] Confirm `Manufactory` component key name and `ProductionRecipeId` type.
- [ ] Confirm `MechanicalNode` component key name.
- [ ] Confirm `Dwelling` component key name.
- [ ] Confirm `BeaverAdult` / `BeaverChild` component names (vs a single `Beaver` component with a `LifeStage` field).
- [ ] Confirm `WellbeingScore` field name on beaver/bot components.
- [ ] Confirm whether `Entities` contains the map itself (as a special entity) or whether terrain is only in `Singletons.TerrainMap`.
- [ ] Confirm Folktails vs Iron Teeth factions: are they differentiated by a faction field on the colony, or by which building templates appear?
- [ ] Confirm `Orientation` values on `BlockObject`: hypothesis `"Cw0"` / `"Cw90"` / `"Cw180"` / `"Cw270"`.

---

## 5. Fixture naming convention

Fixtures follow the pattern coordinated with `qa-engineer`:

```
<biome>-<map-size>-<status>.timber
```

Examples:

| Filename | Meaning |
|---|---|
| `temperate-medium-alive.timber` | Temperate biome, medium map, colony alive |
| `arid-small-dead.timber` | Arid biome, small map, colony dead (post-mortem fixture) |
| `temperate-large-drought.timber` | Temperate biome, large map, mid-drought |
| `corrupted-any-any.timber` | Invalid ZIP, used to test `corrupt` error path |

> See `tests/fixtures/saves/README.md` (created by `qa-engineer`) for the authoritative list of valid values per segment and the anonymization requirements.
