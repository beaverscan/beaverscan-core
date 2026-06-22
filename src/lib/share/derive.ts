// ESLint note for architect: consider adding a no-restricted-imports rule that blocks
// anything inside src/lib/share/ from importing src/app/** or src/components/**,
// mirroring the existing analysis/ rule. This file already has zero UI deps, but
// a lint rule would make it enforceable automatically. Decision belongs to architect,
// not to this file.

import type { WorldFile } from "../timberborn/types";
import type { ProductionBalance } from "../timberborn/analysis/production/types";
import type { DroughtSummary } from "../timberborn/analysis/drought/types";
import type { PowerSummary } from "../timberborn/analysis/power/types";
import type { Postmortem } from "../timberborn/analysis/postmortem/types";
import { detectDeath } from "../timberborn/analysis/postmortem";
import type { BuildingCategory } from "../timberborn/catalog";
import { getBuildingByEntityTemplate } from "../timberborn/catalog";
import { getHeights, getMapSize, getPopulation, getColonyDay, getFactionId } from "../timberborn/world/summary";
import { getFinishedBuildingPoints } from "../timberborn/world/buildings";

import type { SharePayloadV1, BuildingKind, ShareBuildingPoint } from "./types";

// ---------------------------------------------------------------------------
// Internal: BuildingCategory → BuildingKind bucket mapping
// ---------------------------------------------------------------------------

/**
 * Maps catalog BuildingCategory values to the 5 coarse SharePayloadV1 buckets.
 *
 * Rationale for each mapping:
 *   housing   → "house"      (residential buildings, lodges, rowhouses)
 *   food      → "production" (farms, bakeries, grills — produce consumables)
 *   wood      → "production" (lumberjacks, foresters, lumber mills)
 *   industry  → "production" (smelters, gear workshops, mines)
 *   science   → "production" (universities, labs — produce science points)
 *   logistics → "production" (storage yards, hauling posts — part of production chain)
 *   water     → "water"      (pumps, badwater rigs, filtration)
 *   power     → "power"      (water wheels, wind turbines, power wheels)
 *   other     → "other"      (paths, decorations, misc)
 *
 * This mapping is intentionally coarse: the share payload must not reveal detailed
 * production topology, only a visual overview.
 */
const CATEGORY_TO_KIND: Record<BuildingCategory, BuildingKind> = {
  housing: "house",
  food: "production",
  wood: "production",
  industry: "production",
  science: "production",
  logistics: "production",
  water: "water",
  power: "power",
  other: "other",
};

// ---------------------------------------------------------------------------
// Internal: derive map.buildingPoints
// ---------------------------------------------------------------------------

/**
 * Derives the coarse building point list from finished buildings in the world.
 *
 * Rules:
 * - No entity id, no template name, no internal state.
 * - Only x, y, z + kind bucket.
 * - Templates the catalog does not recognize bucket into "other" (no throw), so a
 *   single unknown decoration/mod/natural object never blocks sharing a whole colony.
 */
function deriveBuildingPoints(world: WorldFile): ShareBuildingPoint[] {
  const rawPoints = getFinishedBuildingPoints(world);
  const result: ShareBuildingPoint[] = [];

  for (const point of rawPoints) {
    const building = getBuildingByEntityTemplate(point.templateName);

    // Templates absent from the catalog (mod content, natural objects like trees/ruins,
    // or future game-version entities) bucket into "other" rather than throwing. The
    // building points are a coarse x/y/z/kind map overlay with no PII; refusing to share
    // an entire colony because one decoration is unknown is the wrong tradeoff. Catalog
    // gaps are closed separately via the /update-template-catalog skill.
    const kind: BuildingKind =
      building === null ? "other" : CATEGORY_TO_KIND[building.category];

    result.push({ x: point.x, y: point.y, z: point.z, kind });
  }

  return result;
}

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

/**
 * Derives a privacy-safe, versioned `SharePayloadV1` from in-memory analysis results.
 *
 * This function is PURE:
 * - No disk reads, no fetch, no global state.
 * - `Date.now()` is only called when `options.includeTimestamps === true`.
 * - Does NOT mutate the `input` arguments.
 *
 * Field policy: WHITE-LIST. Only fields explicitly listed in `SharePayloadV1` are included.
 * If a new field in `WorldFile` should be shared, add it to `SharePayloadV1` first.
 * Building templates not in the catalog bucket into the coarse "other" map kind.
 *
 * PII strip rules (§B.4 semana-9-10.md):
 * - `settlementName` → omitted unless `options.includeSettlementName === true`.
 * - `capturedAt`     → omitted unless `options.includeTimestamps === true`.
 * - `mapName`        → always omitted (custom map names can identify players).
 *
 * @param input  The in-memory parsed world + analysis results.
 * @param options The user's share preferences from the ShareDialog.
 * @returns A fully typed, PII-stripped SharePayloadV1 ready for compression.
 *
 * @example
 * ```ts
 * const payload = derivePayloadForShare(
 *   { world, production, drought, power, postmortem: null },
 *   { includeSettlementName: false, includeTimestamps: false, includePostmortem: false }
 * );
 * ```
 */
export function derivePayloadForShare(
  input: {
    world: WorldFile;
    production: ProductionBalance;
    drought: DroughtSummary;
    power: PowerSummary;
    postmortem: Postmortem | null;
  },
  options: SharePayloadV1["options"]
): SharePayloadV1 {
  const { world, production, drought, power, postmortem } = input;

  // ----- Postmortem guard -----
  // If postmortem is null, we cannot include it even if the user asked for it.
  const effectiveIncludePostmortem =
    options.includePostmortem && postmortem !== null;

  // ----- meta -----
  const mapSizeRaw = getMapSize(world);
  const populationRaw = getPopulation(world);
  const colonyDayRaw = getColonyDay(world); // number | null
  const factionIdRaw = getFactionId(world);

  const meta: SharePayloadV1["meta"] = {
    gameVersion: world.GameVersion,
    // Authoritative death state from detectDeath(world) — INDEPENDENT of the
    // includePostmortem toggle. A dead colony shared without the postmortem section
    // is still flagged dead. The OG card and share header consume this (fixes H1).
    isDead: detectDeath(world).isDead,
    // colonyDay: number | null → use undefined so JSON.stringify omits the key when null.
    // This implements the approved deviation: "save sin colonyDay → null, JSON omite la key".
    ...(colonyDayRaw !== null ? { colonyDay: colonyDayRaw } : {}),
    mapSize: mapSizeRaw !== null
      ? { w: mapSizeRaw.x, h: mapSizeRaw.y }
      : { w: 0, h: 0 },
    population: populationRaw !== null
      ? { adults: populationRaw.adults, children: populationRaw.children, total: populationRaw.total }
      : { adults: 0, children: 0, total: 0 },
    ...(factionIdRaw !== null ? { factionId: factionIdRaw } : {}),
    // settlementName: only when explicitly opted in AND the service exists in the save
    ...((): Partial<Pick<SharePayloadV1["meta"], "settlementName">> => {
      if (!options.includeSettlementName) return {};
      const name = deriveSettlementName(world);
      return name !== undefined ? { settlementName: name } : {};
    })(),
    // capturedAt: only when timestamps opted in
    ...(options.includeTimestamps ? { capturedAt: new Date().toISOString() } : {}),
    // mapName: always omitted per §B.4 policy (toggle planned semana 11+)
  };

  // ----- map -----
  const heightsRaw = getHeights(world);
  const buildingPoints = deriveBuildingPoints(world);

  const map: SharePayloadV1["map"] = {
    width: mapSizeRaw?.x ?? 0,
    height: mapSizeRaw?.y ?? 0,
    heights: heightsRaw ?? [],
    buildingPoints,
  };

  // ----- analysis -----
  const analysis: SharePayloadV1["analysis"] = {
    production,
    drought,
    power,
    postmortem: effectiveIncludePostmortem ? postmortem : null,
  };

  // ----- options (effective, not raw) -----
  const effectiveOptions: SharePayloadV1["options"] = {
    includeSettlementName: options.includeSettlementName,
    includeTimestamps: options.includeTimestamps,
    includePostmortem: effectiveIncludePostmortem,
  };

  return {
    version: "v1",
    meta,
    analysis,
    map,
    options: effectiveOptions,
  };
}

// ---------------------------------------------------------------------------
// Internal: settlement name extraction
// ---------------------------------------------------------------------------

/**
 * Attempts to read the settlement name from the save's SettlementNameService.
 * Returns undefined when absent (so the meta key is omitted by JSON.stringify).
 *
 * The settlement name is PII-adjacent (custom names can identify players),
 * so it is only read when `options.includeSettlementName` is true.
 */
function deriveSettlementName(world: WorldFile): string | undefined {
  const singletons = world.Singletons as Record<string, unknown>;
  const svc = singletons["SettlementNameService"];
  if (
    typeof svc === "object" &&
    svc !== null &&
    !Array.isArray(svc) &&
    "Name" in svc &&
    typeof (svc as Record<string, unknown>)["Name"] === "string"
  ) {
    return (svc as Record<string, unknown>)["Name"] as string;
  }
  return undefined;
}
