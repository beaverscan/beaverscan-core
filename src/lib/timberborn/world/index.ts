// Facade for the world read-port. Exports all tolerant helpers for consuming analysis
// and UI layers. Import from here, not from individual files.

export type { PopulationSummary, MapSizeSummary, ColonyCycle } from "./summary";
export {
  getPopulation,
  getColonyCycle,
  getColonyDay,
  getMapSize,
  countFinishedBuildings,
  getHeights,
  getMapName,
  getFactionId,
} from "./summary";

export type { BuildingPoint } from "./buildings";
export { getFinishedBuildingPoints } from "./buildings";

export type { WorkersInfo } from "./workers";
export { getWorkers, buildWorkerIndex } from "./workers";

export type { ManufactoryInfo } from "./manufactory";
export { getManufactory } from "./manufactory";

export type { InventoryEntry } from "./inventory";
export {
  getInventoryGoods,
  getConstructionReservedGoods,
  getGlobalStock,
  getAllStocks,
  getConstructionReservedStock,
} from "./inventory";

export { isPaused } from "./paused";

export type { WeatherCycle } from "./weather";
export { getWeatherCycle } from "./weather";

export type { PowerNode, PowerDeficit } from "./power";
export { getPowerNodes, computeGlobalPowerDeficit } from "./power";

export type { Coords } from "./coordinates";
export { getCoordinates, areAdjacent6 } from "./coordinates";

export type { DwellingPoint } from "./dwelling";
export { getDwellingPoints } from "./dwelling";
