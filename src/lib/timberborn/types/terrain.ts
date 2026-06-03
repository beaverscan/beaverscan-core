// Types for terrain and water data extracted from Singletons in world.json.
// These types are convenience re-shapes for downstream consumers (MapCanvas, analysis)
// and are derived from TerrainMapSingleton / WaterMapSingleton after parsing.
//
// The raw Singleton types live in singletons.ts.
// These types are the parsed/validated form passed to analysis and UI code.

// Known Timberborn biomes.
// CONFIRMED in 1.0 saves: there is NO explicit biome field in world.json singletons or entities.
// Biome is inferred from Singletons.FactionService.Id ("Folktails" or "IronTeeth"),
// which IS confirmed present in all 1.0 saves tested.
// Using string for now so unknown biomes from future DLC do not break the parser.
export type Biome = "Folktails" | "IronTeeth" | string;

// Grid dimensions of the map. Derived from MapSizeSingleton after validation.
export interface MapSize {
  X: number; // width in tiles, 4–256
  Y: number; // height in tiles, 4–256
}

// Terrain elevation data in a form ready for use by MapCanvas and analysis.
// Heights is a flat array in row-major order: index = tileY * size.X + tileX.
//
// ROW-MAJOR CONFIRMED in 1.0 saves:
//   Voxels.Array layout is z * (W * H) + y * W + x.
//   For a 256x256 map: index into layer z is y * 256 + x (row-major, y is the row).
//   The derived heightmap uses index = y * Width + x for tile (x, y). This is ROW-MAJOR.
//
// HEIGHT VALUE RANGE: 1.0 saves use 23 vertical layers for a 256x256 map (1,507,328 / 65,536 = 23).
// Confirmed max height layer index is 22 (0-based), so height values range 0–22.
// The game's UI shows max building height of ~20, consistent with this.
export interface TerrainMap {
  Size: MapSize;
  // Elevation of each tile. Integer values, range 0–22 for a 256x256 map (confirmed 1.0).
  // Index formula: y * Size.X + x (row-major, confirmed).
  Heights: number[];
}

// Water depth per tile in a form ready for use by MapCanvas and analysis.
// Parallel array to TerrainMap.Heights; same index formula applies.
//
// CONFIRMED in 1.0 saves: the singleton key is "WaterMapNew" (NOT "WaterMap").
// "WaterMapNew" has: { Levels: 4, WaterColumns: { Array: "<space-separated tokens>" }, ColumnOutflows: { Array: "..." } }
// "Levels" = 4 means 4 vertical water layers per tile (256*256*4 = 262,144 tokens total for 256x256 map).
// Interpreting water depth from WaterColumns.Array requires summing non-zero layers per tile.
// See world/summary.ts or future water analysis module for parsing logic.
// The old "WaterMap" singleton does NOT exist in 1.0.
export interface WaterMap {
  Size: MapSize;
  // Water level tokens per tile (summed across vertical layers).
  // CONFIRMED field path: Singletons.WaterMapNew.WaterColumns.Array (space-separated string).
  WaterDepths: number[];
}

// Soil moisture per tile. Used for drought analysis.
// CONFIRMED in 1.0 saves: singleton key "SoilMoistureSimulator".
// Shape: { Size: 3, MoistureLevels: { Array: "<space-separated tokens>" } }
// "Size" = 3 means 3 vertical moisture layers (256*256*3 = 196,608 tokens for 256x256 map).
// "MoistureLevels.Array" is a space-separated string of integer tokens.
// Most values are 0 (dry) during a drought. Value range: integers ≥ 0.
// TODO: determine exact scale (0–1.0 or 0–255 int) — not derivable from save alone.
// See docs/catalog-data-sources.md for how to determine this from game Specifications.
export interface SoilMoistureMap {
  Size: MapSize;
  // CONFIRMED field path: Singletons.SoilMoistureSimulator.MoistureLevels.Array (space-sep string).
  MoistureLevels: number[];
}

// Badwater contamination per tile. Used for badtide analysis.
// CONFIRMED in 1.0 saves: singleton key "SoilContaminationSimulator".
// Shape: { Size: 3, ContaminationCandidates: { Array: "..." }, ContaminationLevels: { Array: "..." } }
// "ContaminationLevels.Array" is a space-separated string of integer tokens.
// 256*256*3 = 196,608 tokens for a 256x256 map ("Size" = 3 vertical layers).
// TODO: determine exact scale — not derivable from save alone.
// See docs/catalog-data-sources.md.
export interface ContaminationMap {
  Size: MapSize;
  // CONFIRMED field path: Singletons.SoilContaminationSimulator.ContaminationLevels.Array.
  ContaminationLevels: number[];
}

// Helper: compute tile index in a flat row-major array.
// Assumes row-major ordering (not yet confirmed, see TODO in TerrainMap).
export function tileIndex(x: number, y: number, mapWidth: number): number {
  return y * mapWidth + x;
}
