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

// CONFIRMED ABSENT in 1.0 saves: "WeatherDurationService" does NOT exist as a singleton key.
// The old monolithic WeatherDurationService was replaced in 1.0 by separate services:
//   - "HazardousWeatherService": { HazardousWeatherDuration: number, IsDrought: boolean }
//   - "DroughtWeather": { MinDroughtDuration, MaxDroughtDuration, HandicapMultiplier, HandicapCycles }
//   - "BadtideWeather": { MinBadtideWeatherDuration, MaxBadtideWeatherDuration, ... }
//   - "TemperateWeatherDurationService": { MinTemperateWeatherDuration, MaxTemperateWeatherDuration, TemperateWeatherDuration }
//   - "HazardousWeatherHistory": { HistoryData: [{ HazardousWeatherId: string, Duration: number }] }
//
// This interface is kept for pre-1.0 backward compatibility only.
export interface WeatherDurationServiceSingleton {
  // Pre-1.0 field names — none of these exist in 1.0 saves.
  CycleDayNumber?: number;
  CycleLength?: number;
  DroughtDuration?: number;
  IsBadtide?: boolean;
  IsDrought?: boolean;
}

// CONFIRMED in 1.0 saves: singleton key "HazardousWeatherService".
// This is the primary drought/badtide state source in 1.0.
// HazardousWeatherDuration: current or upcoming hazardous weather duration in days (integer).
// IsDrought: true when a drought is currently active.
// Note: badtide state is NOT directly exposed as IsBadtide here.
// To detect badtide, cross-reference HazardousWeatherHistory.HistoryData
// for the most recent event with HazardousWeatherId === "BadtideWeather".
export interface HazardousWeatherServiceSingleton {
  HazardousWeatherDuration: number;
  IsDrought: boolean;
}

// CONFIRMED in 1.0 saves: singleton key "DroughtWeather".
// Static configuration for drought difficulty (not live cycle state).
export interface DroughtWeatherSingleton {
  MinDroughtDuration: number;
  MaxDroughtDuration: number;
  HandicapMultiplier: number;
  HandicapCycles: number;
}

// CONFIRMED in 1.0 saves: singleton key "BadtideWeather".
// Static configuration for badtide difficulty.
export interface BadtideWeatherSingleton {
  MinBadtideWeatherDuration: number;
  MaxBadtideWeatherDuration: number;
  HandicapMultiplier: number;
  HandicapCycles: number;
  CyclesBeforeRandomizing: number;
  ChanceBadtideWeather: number;
}

// CONFIRMED in 1.0 saves: singleton key "TemperateWeatherDurationService".
// Contains current temperate (non-hazardous) phase duration.
export interface TemperateWeatherDurationServiceSingleton {
  MinTemperateWeatherDuration: number;
  MaxTemperateWeatherDuration: number;
  TemperateWeatherDuration: number;
}

// CONFIRMED in 1.0 saves: singleton key "HazardousWeatherHistory".
// Rolling history of past hazardous weather events with their durations.
export interface HazardousWeatherHistorySingleton {
  HistoryData: Array<{
    HazardousWeatherId: string; // e.g. "DroughtWeather" | "BadtideWeather"
    Duration: number;           // in days
  }>;
}

// CONFIRMED in 1.0 saves: singleton key "WorkingHoursManager".
// WorkedPartOfDay: fraction of day beavers spend working (0.6666667 = 16h of 24h).
export interface WorkingHoursManagerSingleton {
  WorkedPartOfDay: number;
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
  // CONFIRMED in 1.0 saves: terrain uses TerrainMap.Voxels.Array (3D voxel array), NOT Heights.
  // Shape: { Array: "<space-separated integers>" }
  // Token count = W * H * numLayers (1,507,328 = 256 * 256 * 23 for the tested 256x256 map).
  // Layout: index = z * (W * H) + y * W + x (row-major within each z-layer).
  // Heights is NOT present in 1.0 saves — present only in pre-1.0 (charperbonaroo-era) saves.
  Voxels?: { Array?: string | number[] } | unknown;
  // Present only in pre-1.0 saves. Kept for backwards compat; absent in all 1.0 saves tested.
  Heights?: unknown;
}

export interface WaterMapSingleton {
  // CONFIRMED ABSENT in 1.0 saves: "WaterMap" singleton does NOT exist.
  // The confirmed 1.0 singleton key is "WaterMapNew" — see WaterMapNewSingleton below.
  // This interface retained as a pre-1.0 fallback only.
  WaterDepths?: number[];
}

// CONFIRMED in 1.0 saves: singleton key "WaterMapNew".
// Shape: { Levels: number, WaterColumns: { Array: "<space-sep tokens>" }, ColumnOutflows: { Array: "..." } }
// Levels = 4 for the tested 256x256 map (4 vertical water layers).
// WaterColumns.Array token count = W * H * Levels (262,144 for 256x256x4).
export interface WaterMapNewSingleton {
  Levels: number;
  WaterColumns?: { Array?: string };
  ColumnOutflows?: { Array?: string };
}

// CONFIRMED in 1.0 saves: "SoilMoistureSimulator" singleton key.
// Shape: { Size: number, MoistureLevels: { Array: "<space-sep tokens>" } }
// Size = 3 (3 vertical moisture layers). Token count = W * H * Size.
// MoistureLevels.Array is a space-separated string of integer tokens.
export interface SoilMoistureSimulatorSingleton {
  Size?: number;
  MoistureLevels?: { Array?: string } | number[];
}

// CONFIRMED in 1.0 saves: "SoilContaminationSimulator" singleton key.
// Shape: { Size: number, ContaminationCandidates: { Array: "..." }, ContaminationLevels: { Array: "..." } }
export interface SoilContaminationSimulatorSingleton {
  Size?: number;
  ContaminationCandidates?: { Array?: string };
  ContaminationLevels?: { Array?: string } | number[];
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

// Note: The canonical types for SoilMoistureSimulator and SoilContaminationSimulator
// are defined above (after WaterMapNewSingleton) with CONFIRMED 1.0 field shapes.
// ResourceContaminationMap does NOT exist in 1.0 — the confirmed key is SoilContaminationSimulator.

/** @deprecated Use SoilContaminationSimulatorSingleton. "ResourceContaminationMap" does not exist in 1.0. */
export interface ResourceContaminationMapSingleton {
  ContaminationLevels?: { Array?: string } | number[];
}

// PopulationService does NOT exist in 1.0 saves.
// It is removed from the Singletons interface. If encountered in pre-1.0 saves,
// it will be accessible via the index signature [key: string]: unknown.

// The Singletons block in world.json is a flat object keyed by service name.
// All fields are optional because any singleton may be absent in older saves.
// Fields marked "Confirmed 1.0" were verified against real 1.0.12.6 and 1.0.13.0 saves.
export interface Singletons {
  // Confirmed in 1.0 saves.
  DayNightCycle?: DayNightCycleSingleton;
  PlayTime?: PlayTimeSingleton;
  // WeatherDurationService does NOT exist in 1.0 saves (replaced by below services).
  // Kept for pre-1.0 compat.
  WeatherDurationService?: WeatherDurationServiceSingleton;
  // Confirmed 1.0: replaces WeatherDurationService. Primary drought/badtide state.
  HazardousWeatherService?: HazardousWeatherServiceSingleton;
  // Confirmed 1.0: drought difficulty config.
  DroughtWeather?: DroughtWeatherSingleton;
  // Confirmed 1.0: badtide difficulty config.
  BadtideWeather?: BadtideWeatherSingleton;
  // Confirmed 1.0: temperate phase duration config.
  TemperateWeatherDurationService?: TemperateWeatherDurationServiceSingleton;
  // Confirmed 1.0: rolling history of past hazardous weather events.
  HazardousWeatherHistory?: HazardousWeatherHistorySingleton;
  // Confirmed 1.0: beaver working hours fraction.
  WorkingHoursManager?: WorkingHoursManagerSingleton;
  // Confirmed 1.0: MapSize.Size.{X,Y} (nested). See MapSizeSingleton for schema.
  MapSize?: MapSizeSingleton;
  // Confirmed 1.0.
  TerrainMap?: TerrainMapSingleton;
  // Pre-1.0 compat only. In 1.0 the key is "WaterMapNew".
  WaterMap?: WaterMapSingleton;
  // Confirmed 1.0: replaces WaterMap.
  WaterMapNew?: WaterMapNewSingleton;
  // Pre-1.0 compat only. "SettlementNameService" does NOT exist in 1.0 saves.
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
  // Confirmed 1.0: soil moisture per tile.
  SoilMoistureSimulator?: SoilMoistureSimulatorSingleton;
  // Confirmed 1.0: badwater contamination per tile. ("ResourceContaminationMap" does NOT exist in 1.0.)
  SoilContaminationSimulator?: SoilContaminationSimulatorSingleton;
  // Pre-1.0 compat only — deprecated.
  ResourceContaminationMap?: ResourceContaminationMapSingleton;
  // Allow unknown singletons introduced in future game versions without breaking the parser.
  // reason: game adds new services with patches; Record allows forward compatibility.
  [key: string]: unknown;
}
