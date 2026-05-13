// Types for the Singletons block of world.json.
// Each service is optional: older saves may predate a given service's introduction.
// All field names use the game's exact serialization keys — do not rename for aesthetics.
// Fields marked TODO need confirmation against real fixtures in week 1.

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
  // Elapsed in-game days since colony start (integer part = day number).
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
  // TODO: verify field name ("CycleDayNumber" vs "DayInCycle" or similar)
  CycleDayNumber: number;
  // Total length of the current weather cycle in days.
  // TODO: verify field name ("CycleLength" vs "TotalCycleDays")
  CycleLength: number;
  // Length of the drought portion within the cycle in days.
  // TODO: verify field name ("DroughtDuration") and type (int vs float)
  DroughtDuration: number;
  // Whether the colony is currently in a badtide event.
  // TODO: verify field name ("IsBadtide") and confirm it's a boolean
  IsBadtide: boolean;
  // Whether a drought is active right now.
  // TODO: verify field name ("IsDrought")
  IsDrought: boolean;
}

export interface MapSizeSingleton {
  // Map width in tiles. Valid range: 4–256.
  X: number;
  // Map height in tiles. Valid range: 4–256.
  Y: number;
}

export interface TerrainMapSingleton {
  // Flat array of tile elevations. Length must equal MapSize.X * MapSize.Y.
  // Hypothesis: row-major, index = tileY * mapX + tileX.
  // TODO: verify row-major vs column-major ordering against a real fixture.
  Heights: number[];
}

export interface WaterMapSingleton {
  // Depth of water per tile. Parallel to TerrainMap.Heights.
  // TODO: verify field name ("WaterDepths" vs "Depths" or "WaterLevels")
  WaterDepths: number[];
}

export interface SettlementNameServiceSingleton {
  // Player-chosen colony name. PII: must be stripped before sharing.
  // TODO: verify exact field name ("SettlementName" vs "Name")
  SettlementName: string;
}

export interface SoilMoistureSimulatorSingleton {
  // Moisture level per tile. Parallel to TerrainMap.Heights.
  // TODO: verify singleton key name ("SoilMoistureSimulator") and field name ("MoistureLevels")
  MoistureLevels: number[];
}

export interface ResourceContaminationMapSingleton {
  // Badwater contamination level per tile. Parallel to TerrainMap.Heights.
  // TODO: verify singleton key name ("ResourceContaminationMap") and field name ("ContaminationLevels")
  ContaminationLevels: number[];
}

export interface PopulationServiceSingleton {
  // TODO: verify singleton key name ("PopulationService") and all field names below.
  NumberOfBeavers: number;
  NumberOfBots: number;
  NumberOfAdults: number;
  NumberOfChildren: number;
}

// The Singletons block in world.json is a flat object keyed by service name.
// All fields are optional because any singleton may be absent in older saves.
export interface Singletons {
  DayNightCycle?: DayNightCycleSingleton;
  PlayTime?: PlayTimeSingleton;
  // TODO: verify exact key name for the weather/drought service singleton
  WeatherDurationService?: WeatherDurationServiceSingleton;
  MapSize?: MapSizeSingleton;
  TerrainMap?: TerrainMapSingleton;
  WaterMap?: WaterMapSingleton;
  SettlementNameService?: SettlementNameServiceSingleton;
  // TODO: verify exact key name ("SoilMoistureSimulator")
  SoilMoistureSimulator?: SoilMoistureSimulatorSingleton;
  // TODO: verify exact key name ("ResourceContaminationMap")
  ResourceContaminationMap?: ResourceContaminationMapSingleton;
  // TODO: verify exact key name ("PopulationService")
  PopulationService?: PopulationServiceSingleton;
  // Allow unknown singletons introduced in future game versions without breaking the parser.
  // reason: game adds new services with patches; Record allows forward compatibility.
  [key: string]: unknown;
}
