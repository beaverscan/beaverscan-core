// Pure helpers: reads inventory contents from entities and aggregates stock across a WorldFile.
// No exceptions thrown. No DOM access.
//
// Timberborn 1.0 inventory shapes (confirmed against real saves):
//
//   Namespaced component keys:
//     "Inventory:Stockpile", "Inventory:Manufactory", "Inventory:SimpleOutputInventory",
//     "Inventory:GoodStack", "Inventory:Wonder", "Inventory:FireworkLauncher"
//     → Storage.Goods[{ Good: string, Amount: number }]   (Good is a plain string)
//
//   Excluded from general stock counts:
//     "Inventory:ConstructionSite"  — materials reserved for construction-in-progress;
//                                     not available to the colony as usable stock.
//
//   Legacy (pre-1.0) shapes still handled for compat:
//     Plain "Inventory" component, or Goods items with { Good: { Id: string }, Amount }
//     or flat { GoodId: string, Amount } shape.

import type { WorldFile, Entity } from "../types";

export interface InventoryEntry {
  goodId: string;
  amount: number;
}

// Narrows unknown to a plain object (not null, not array).
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parses a single inventory item in any of the known shapes:
 *   - 1.0 shape:    { Good: string, Amount: number }
 *   - Legacy nested: { Good: { Id: string }, Amount: number }
 *   - Legacy flat:   { GoodId: string, Amount: number }
 *
 * Returns null when the item is unrecognized or Amount is negative.
 */
function parseInventoryItem(item: unknown): InventoryEntry | null {
  if (!isPlainObject(item)) return null;

  const amount = item["Amount"];
  if (typeof amount !== "number" || amount < 0) return null;

  // 1.0 shape: Good is a plain string
  const goodField = item["Good"];
  if (typeof goodField === "string" && goodField.length > 0) {
    return { goodId: goodField, amount };
  }

  // Legacy nested shape: { Good: { Id: "..." }, Amount: number }
  if (isPlainObject(goodField)) {
    const id = goodField["Id"];
    if (typeof id === "string" && id.length > 0) {
      return { goodId: id, amount };
    }
  }

  // Legacy flat shape: { GoodId: "...", Amount: number }
  const goodId = item["GoodId"];
  if (typeof goodId === "string" && goodId.length > 0) {
    return { goodId, amount };
  }

  return null;
}

/**
 * Reads all items from a single inventory component value.
 *
 * In 1.0 the structure is: { Storage: { Goods: [...] } }
 * Legacy fallback tries: { Storage: [...] }, { Goods: [...] }, { Contents: [...] }
 */
function parseInventoryComponent(inv: unknown): InventoryEntry[] {
  if (!isPlainObject(inv)) return [];

  // 1.0 shape: Storage is an object with a Goods array
  const storage = inv["Storage"];
  if (isPlainObject(storage)) {
    const goods = storage["Goods"];
    if (Array.isArray(goods)) {
      return goods.flatMap((item) => {
        const parsed = parseInventoryItem(item);
        return parsed !== null ? [parsed] : [];
      });
    }
  }

  // Legacy shape: Storage is a direct array
  if (Array.isArray(storage)) {
    return storage.flatMap((item) => {
      const parsed = parseInventoryItem(item);
      return parsed !== null ? [parsed] : [];
    });
  }

  // Legacy fallbacks: Goods or Contents as direct arrays
  for (const field of ["Goods", "Contents"] as const) {
    const raw = inv[field];
    if (Array.isArray(raw)) {
      return raw.flatMap((item) => {
        const parsed = parseInventoryItem(item);
        return parsed !== null ? [parsed] : [];
      });
    }
  }

  return [];
}

/**
 * Reads all inventory goods from a single entity.
 *
 * Iterates over all component keys starting with "Inventory:" except
 * "Inventory:ConstructionSite" (materials reserved for construction — not usable stock).
 * Also handles the legacy plain "Inventory" key for pre-1.0 compat.
 *
 * Returns an array of { goodId, amount } entries (may be empty).
 */
export function getInventoryGoods(entity: Entity): InventoryEntry[] {
  const components = entity.Components;
  if (!isPlainObject(components)) return [];

  const result: InventoryEntry[] = [];

  for (const [key, value] of Object.entries(components)) {
    // Include all "Inventory:*" subtypes except ConstructionSite
    if (key.startsWith("Inventory:")) {
      if (key === "Inventory:ConstructionSite") continue;
      const entries = parseInventoryComponent(value);
      for (const e of entries) result.push(e);
      continue;
    }

    // Legacy pre-1.0: plain "Inventory" component
    if (key === "Inventory") {
      const entries = parseInventoryComponent(value);
      for (const e of entries) result.push(e);
    }
  }

  return result;
}

/**
 * Reads construction-reserved inventory for an entity (Inventory:ConstructionSite).
 * Separated from usable stock intentionally — do NOT include in general balance calcs.
 */
export function getConstructionReservedGoods(entity: Entity): InventoryEntry[] {
  const components = entity.Components;
  if (!isPlainObject(components)) return [];

  const inv = components["Inventory:ConstructionSite"];
  return parseInventoryComponent(inv);
}

/**
 * Aggregates the amount of a specific goodId across all entity inventories in the world.
 * Useful for drought stock checks on a single good.
 *
 * O(n) over all entities. Prefer getAllStocks() when you need multiple goods.
 */
export function getGlobalStock(world: WorldFile, goodId: string): number {
  const entities = world.Entities;
  if (!Array.isArray(entities)) return 0;

  let total = 0;
  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const goods = getInventoryGoods(entity);
    for (const entry of goods) {
      if (entry.goodId === goodId) {
        total += entry.amount;
      }
    }
  }
  return total;
}

/**
 * Builds a Map<goodId, totalAmount> by aggregating all non-construction inventories.
 * Single pass — use this when you need stocks of multiple goods.
 *
 * O(n * k) where n = entities, k = avg inventory entries per entity.
 */
export function getAllStocks(world: WorldFile): Map<string, number> {
  const result = new Map<string, number>();
  const entities = world.Entities;
  if (!Array.isArray(entities)) return result;

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const goods = getInventoryGoods(entity);
    for (const entry of goods) {
      const prev = result.get(entry.goodId) ?? 0;
      result.set(entry.goodId, prev + entry.amount);
    }
  }
  return result;
}

/**
 * Builds a Map<goodId, totalAmount> for construction-reserved materials across all entities.
 * These goods are NOT available to the colony — kept separate to avoid inflating stock counts.
 */
export function getConstructionReservedStock(world: WorldFile): Map<string, number> {
  const result = new Map<string, number>();
  const entities = world.Entities;
  if (!Array.isArray(entities)) return result;

  for (const rawEntity of entities) {
    const entity = rawEntity as Entity;
    const goods = getConstructionReservedGoods(entity);
    for (const entry of goods) {
      const prev = result.get(entry.goodId) ?? 0;
      result.set(entry.goodId, prev + entry.amount);
    }
  }
  return result;
}
