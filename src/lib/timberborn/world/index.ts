// Facade for the world read-port. Exports all tolerant helpers for consuming analysis
// and UI layers. Import from here, not from individual files.

export type { PopulationSummary, MapSizeSummary } from "./summary";
export {
  getPopulation,
  getColonyDay,
  getMapSize,
  countFinishedBuildings,
  getHeights,
} from "./summary";

export type { BuildingPoint } from "./buildings";
export { getFinishedBuildingPoints } from "./buildings";

export type { WorkersInfo } from "./workers";
export { getWorkers } from "./workers";

export type { ManufactoryInfo } from "./manufactory";
export { getManufactory } from "./manufactory";

export type { InventoryEntry } from "./inventory";
export { getInventoryGoods, getGlobalStock, getAllStocks } from "./inventory";

export { isPaused } from "./paused";

export type { WeatherCycle } from "./weather";
export { getWeatherCycle } from "./weather";

export type { PowerNode, PowerDeficit } from "./power";
export { getPowerNodes, computeGlobalPowerDeficit } from "./power";
