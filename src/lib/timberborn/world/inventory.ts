// Pure helpers: reads inventory contents from entities and aggregates stock across a WorldFile.
// No exceptions thrown. No DOM access.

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
 * Parses a single inventory item in either of the two known shapes:
 *   - Nested: { Good: { Id: string }, Amount: number }
 *   - Flat:   { GoodId: string, Amount: number }
 *
 * Returns null when the item is unrecognized.
 */
function parseInventoryItem(item: unknown): InventoryEntry | null {
  if (!isPlainObject(item)) return null;

  const amount = item["Amount"];
  if (typeof amount !== "number" || amount < 0) return null;

  // Nested shape: { Good: { Id: "..." }, Amount: number }
  const goodField = item["Good"];
  if (isPlainObject(goodField)) {
    const id = goodField["Id"];
    if (typeof id === "string" && id.length > 0) {
      return { goodId: id, amount };
    }
  }

  // Flat shape: { GoodId: "...", Amount: number }
  const goodId = item["GoodId"];
  if (typeof goodId === "string" && goodId.length > 0) {
    return { goodId, amount };
  }

  return null;
}

/**
 * Reads Inventory component from an entity and returns all goods with their amounts.
 *
 * Storage array field name fallback order (first array found wins):
 *   1. Storage
 *   2. Goods
 *   3. Contents
 * TODO: verify exact field name against real 1.0 fixtures.
 *
 * Returns [] when the Inventory component is absent, malformed, or contains no valid items.
 */
export function getInventoryGoods(entity: Entity): InventoryEntry[] {
  const components = entity.Components;
  if (!isPlainObject(components)) return [];

  const inv = components["Inventory"];
  if (!isPlainObject(inv)) return [];

  const storageFieldCandidates = ["Storage", "Goods", "Contents"] as const;

  let rawItems: unknown = undefined;
  for (const field of storageFieldCandidates) {
    const val = inv[field];
    if (Array.isArray(val)) {
      rawItems = val;
      break;
    }
  }

  if (!Array.isArray(rawItems)) return [];

  const result: InventoryEntry[] = [];
  for (const item of rawItems) {
    const parsed = parseInventoryItem(item);
    if (parsed !== null) {
      result.push(parsed);
    }
  }
  return result;
}

/**
 * Aggregates the amount of a specific goodId across all entity inventories in the world.
 * Useful for drought stock checks.
 *
 * O(n) over all entities — called once per goodId. Prefer getAllStocks() when you need
 * multiple goods to avoid repeated full scans.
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
 * Builds a Map<goodId, totalAmount> by aggregating all inventories in the world.
 * Scans entities once — use this when you need stocks of multiple goods.
 *
 * O(n * k) where n = entities, k = avg inventory entries per entity.
 * reason: single-pass aggregation is the minimum complexity; per-good scans would be O(n*m).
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
