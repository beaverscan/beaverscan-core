// Types for terrain and water data extracted from Singletons in world.json.
// These types are convenience re-shapes for downstream consumers (MapCanvas, analysis)
// and are derived from TerrainMapSingleton / WaterMapSingleton after parsing.
//
// The raw Singleton types live in singletons.ts.
// These types are the parsed/validated form passed to analysis and UI code.

// Known Timberborn biomes. The save file does not appear to declare the biome
// explicitly — it is inferred from which building templates appear.
// TODO: verify if there is a biome field anywhere in world.json (singleton or entity).
// Using string for now so unknown biomes from future DLC do not break the parser.
export type Biome = "Folktails" | "IronTeeth" | string;

// Grid dimensions of the map. Derived from MapSizeSingleton after validation.
export interface MapSize {
  X: number; // width in tiles, 4–256
  Y: number; // height in tiles, 4–256
}

// Terrain elevation data in a form ready for use by MapCanvas and analysis.
// Heights is a flat array in row-major order: index = tileY * size.X + tileX.
// TODO: verify row-major assumption against real fixture. If column-major,
// index would be tileX * size.Y + tileY — this matters for the map renderer.
export interface TerrainMap {
  Size: MapSize;
  // Elevation of each tile. Integer values (game uses integer heights).
  // TODO: verify value range — hypothesis 0–15 based on the game's building UI.
  Heights: number[];
}

// Water depth per tile in a form ready for use by MapCanvas and analysis.
// Parallel array to TerrainMap.Heights; same index formula applies.
export interface WaterMap {
  Size: MapSize;
  // Water depth at each tile. Float values (game uses fractional water depths).
  // TODO: verify field name in raw Singleton ("WaterDepths" vs "Depths" or "WaterLevels").
  // TODO: verify value range (0.0 = dry, 1.0 = full tile? or arbitrary float?).
  WaterDepths: number[];
}

// Soil moisture per tile. Used for drought analysis.
// TODO: verify if this data exists as a flat singleton array or per-entity.
export interface SoilMoistureMap {
  Size: MapSize;
  // TODO: verify field name and value range (0.0–1.0 or 0–255 int?).
  MoistureLevels: number[];
}

// Badwater contamination per tile. Used for badtide analysis.
// TODO: verify if this data exists as a flat singleton array or per-entity.
export interface ContaminationMap {
  Size: MapSize;
  // TODO: verify field name and value range.
  ContaminationLevels: number[];
}

// Helper: compute tile index in a flat row-major array.
// Assumes row-major ordering (not yet confirmed, see TODO in TerrainMap).
export function tileIndex(x: number, y: number, mapWidth: number): number {
  return y * mapWidth + x;
}
