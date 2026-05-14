// Types for the Singletons block of world.json.
// Each service is optional: older saves may predate a given service's introduction.
// All field names use the game's exact serialization keys — do not rename for aesthetics.
// Fields confirmed against 17 real 1.0 saves (versions 1.0.12.6–1.0.13.0).

export interface Vector3Int {
  X: number;
  Y: number;
  Z: number;
}

// Kept separate from Vector3Int because some components use floats for position.
export interface Vector3 {
  X: number;
  Y: number;
  Z: number;
}

export interface DayNightCycleSingleton {
  // Elapsed in-game days since colony start (monotonic, integer part = day number).
  // This is the ABSOLUTE day count from colony start, not the cycle display.
  // Example: save "Day 26-1" has DayNumber=510, NOT 26.
  // Use GameCycleService for the cycle display the player sees.
  DayNumber: number;
  // Fractional progress through the current day, 0.0 (dawn) to 1.0 (next dawn).
  DayProgress: number;
}

export interface PlayTimeSingleton {
  // Cumulative real-world seconds the player has had the game open for this save.
  PlayTime: number;
}

export interface WeatherDurationServiceSingleton {
  // Days elapsed within the current weather cycle.
  // TODO-verify: field name ("CycleDayNumber" vs "DayInCycle" or similar).
  CycleDayNumber?: number;
  // Total length of the current weather cycle in days.
  // TODO-verify: field name ("CycleLength" vs "TotalCycleDays").
  CycleLength?: number;
  // Length of the drought portion within the cycle in days.
  // TODO-verify: field name ("DroughtDuration") and type (int vs float).
  DroughtDuration?: number;
  // Whether the colony is currently in a badtide event.
  // TODO-verify: field name ("IsBadtide") and confirm it's a boolean.
  IsBadtide?: boolean;
  // Whether a drought is active right now.
  // TODO-verify: field name ("IsDrought").
  IsDrought?: boolean;
}

// Confirmed in 1.0 saves: MapSize.Size.{X,Y} — NOT MapSize.{X,Y}.
// The top-level MapSize singleton has a nested Size object.
export interface MapSizeSingleton {
  Size: {
    // Map width in tiles. Valid range: 4–256.
    X: number;
    // Map height in tiles. Valid range: 4–256.
    Y: number;
  };
}

export interface TerrainMapSingleton {
  // In 1.0 saves, terrain uses TerrainMap.Voxels (3D array), NOT Heights.
  // Heights is NOT present in 1.0 saves — do not use.
  // TODO: extract a 2D heightmap from Voxels in a future iteration (post-MVP).
  Voxels?: unknown;
  // Heights may appear in pre-1.0 saves (charperbonaroo v20210917).
  // Kept here for backwards compatibility; getHeights() returns null for 1.0 saves
  // because Heights is absent. The field is optional and explicitly not used for 1.0.
  Heights?: unknown;
}

export interface WaterMapSingleton {
  // Depth of water per tile. Parallel to terrain tile grid.
  // TODO-verify: field name ("WaterDepths" vs "Depths" or "WaterLevels").
  WaterDepths?: number[];
}

// Confirmed: SettlementNameService exists but may not carry colony name in 1.0.
// MapNameService.Name is the map name (e.g. "Oasis") — NOT the colony name.
// Colony name (PII) may not be stored separately in 1.0 saves.
export interface SettlementNameServiceSingleton {
  // Player-chosen colony name. PII: must be stripped before sharing.
  // TODO-verify: exact field name ("SettlementName" vs "Name").
  SettlementName?: string;
  Name?: string;
}

// Confirmed in 1.0 saves: MapNameService singleton with map name and resource flag.
export interface MapNameServiceSingleton {
  // Name of the map (e.g. "Oasis"). NOT the colony name.
  Name: string;
  // Whether this is a resource map (maps not suitable as colony locations).
  IsResource?: boolean;
}

// Confirmed in 1.0 saves: FactionService singleton with faction identifier.
export interface FactionServiceSingleton {
  // "Folktails" or "IronTeeth".
  Id: string;
}

// Confirmed in 1.0 saves: GameCycleService with the cycle display shown to the player.
// The autosave filename "Day 26-1.autosave" corresponds to Cycle=26, CycleDay=1.
export interface GameCycleServiceSingleton {
  // The cycle number shown in the game UI (e.g. "Day 26-1" → Cycle = 26).
  Cycle: number;
  // The day within the cycle (e.g. "Day 26-1" → CycleDay = 1).
  CycleDay: number;
}

// Confirmed in 1.0 saves: ScienceService.SciencePoints.
export interface ScienceServiceSingleton {
  SciencePoints: number;
}

// Confirmed in 1.0 saves: BotPopulation.BotCreated is a bool, NOT a count.
export interface BotPopulationSingleton {
  BotCreated: boolean;
}

// Confirmed in 1.0 saves: BeaverNameService.Names is a string[] (pool of random names).
export interface BeaverNameServiceSingleton {
  Names: string[];
}

export interface SoilMoistureSimulatorSingleton {
  // Moisture level per tile.
  // TODO-verify: singleton key name and field name ("MoistureLevels").
  MoistureLevels?: number[];
}

export interface ResourceContaminationMapSingleton {
  // Badwater contamination level per tile.
  // TODO-verify: singleton key name and field name ("ContaminationLevels").
  ContaminationLevels?: number[];
}

// PopulationService does NOT exist in 1.0 saves.
// It is removed from the Singletons interface. If encountered in pre-1.0 saves,
// it will be accessible via the index signature [key: string]: unknown.

// The Singletons block in world.json is a flat object keyed by service name.
// All fields are optional because any singleton may be absent in older saves.
export interface Singletons {
  DayNightCycle?: DayNightCycleSingleton;
  PlayTime?: PlayTimeSingleton;
  WeatherDurationService?: WeatherDurationServiceSingleton;
  // Confirmed: MapSize.Size.{X,Y} (nested). See MapSizeSingleton for schema.
  MapSize?: MapSizeSingleton;
  TerrainMap?: TerrainMapSingleton;
  WaterMap?: WaterMapSingleton;
  SettlementNameService?: SettlementNameServiceSingleton;
  // Confirmed in 1.0 saves.
  MapNameService?: MapNameServiceSingleton;
  // Confirmed in 1.0 saves.
  FactionService?: FactionServiceSingleton;
  // Confirmed in 1.0 saves.
  GameCycleService?: GameCycleServiceSingleton;
  // Confirmed in 1.0 saves.
  ScienceService?: ScienceServiceSingleton;
  // Confirmed in 1.0 saves.
  BotPopulation?: BotPopulationSingleton;
  // Confirmed in 1.0 saves.
  BeaverNameService?: BeaverNameServiceSingleton;
  SoilMoistureSimulator?: SoilMoistureSimulatorSingleton;
  ResourceContaminationMap?: ResourceContaminationMapSingleton;
  // Allow unknown singletons introduced in future game versions without breaking the parser.
  // reason: game adds new services with patches; Record allows forward compatibility.
  [key: string]: unknown;
}
