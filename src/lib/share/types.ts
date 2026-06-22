// SharePayloadV1 — the versioned contract that travels from the browser to POST /api/share.
// Any change to this interface that is backwards-incompatible MUST bump the version discriminant
// and introduce SharePayloadV2 (do not mutate this interface in place).
//
// Vive aquí (beaverscan-core, público MIT) porque la lógica de strip de PII es auditable.
// beaverscan-app importa este tipo para tipar el body que persiste en R2.
//
// Reference: docs/semana-9-10.md §B.4

import type { ProductionBalance } from "../timberborn/analysis/production/types";
import type { DroughtSummary } from "../timberborn/analysis/drought/types";
import type { PowerSummary } from "../timberborn/analysis/power/types";
import type { Postmortem } from "../timberborn/analysis/postmortem/types";

// Re-export analysis types used in the payload so consumers only need one import
export type { ProductionBalance, DroughtSummary, PowerSummary, Postmortem };

/**
 * The five visual buckets for map building points.
 * Derived from BuildingCategory in the catalog; the exact mapping lives in derive.ts.
 * Intentionally coarse — no ids, no names, privacy-safe.
 */
export type BuildingKind = "house" | "production" | "water" | "power" | "other";

/**
 * A single building point for the 2D map preview in /s/[id].
 * Contains ONLY grid position + kind bucket. No entity ids, no template names.
 */
export interface ShareBuildingPoint {
  x: number;
  y: number;
  z: number;
  kind: BuildingKind;
}

/**
 * The versioned share payload contract (v1).
 *
 * Produced by `derivePayloadForShare` in core, compressed by `compressSharePayload`,
 * then uploaded to POST /api/share. Stored in Cloudflare R2 as gzipped JSON.
 *
 * IMPORTANT: This type is a whitelist. Any field not listed here MUST NOT appear
 * in the serialized output. `derivePayloadForShare` enforces this via UnknownShareFieldError.
 *
 * @example
 * ```ts
 * import { derivePayloadForShare } from "@beaverscan/core/share";
 * const payload = derivePayloadForShare({ world, production, drought, power, postmortem }, options);
 * // payload satisfies SharePayloadV1
 * ```
 */
export interface SharePayloadV1 {
  /** Schema version discriminant. Always "v1" for this interface. */
  version: "v1";

  /**
   * Non-PII metadata derived from the save file.
   * All fields are either safe-to-share game state or explicitly opt-in.
   */
  meta: {
    /** Game engine version string, e.g. "0.7.6". */
    gameVersion: string;

    /**
     * Absolute monotonic day counter (DayNightCycle.DayNumber).
     * Nullable because very early saves (pre-1.0) may not carry the DayNightCycle singleton.
     * When null, `JSON.stringify` omits the key entirely (undefined would also work, but
     * the explicit null makes the intent clear in TypeScript — the field is KNOWN to be absent,
     * not accidentally forgotten).
     *
     * Implementation note: use `colonyDay: x ?? undefined` to guarantee JSON.stringify omits
     * the key when the value is null (JSON.stringify skips undefined values in objects).
     */
    colonyDay?: number;

    /** Map dimensions in tiles. */
    mapSize: { w: number; h: number };

    /** Population counts at save time. */
    population: { adults: number; children: number; total: number };

    /**
     * Whether the colony is dead at save time. Authoritative death state from
     * `detectDeath(world)` (true when population.total === 0).
     *
     * IMPORTANT: this is INDEPENDENT of `options.includePostmortem`. A dead colony
     * shared WITHOUT the postmortem section is still flagged dead here. Consumers
     * (OG card "Colony lost" chip, share page header) MUST read this field — NOT
     * `analysis.postmortem !== null`, which only tracks the user's include toggle.
     *
     * Added in the 9-10 closure (pre-launch, no stored v1 shares existed) as an
     * additive required field on v1 — see PLAN.md §15.7 (fix H1).
     */
    isDead: boolean;

    /**
     * Faction identifier, e.g. "Folktails" or "IronTeeth".
     * Optional because FactionService may be absent in old saves.
     */
    factionId?: string;

    /**
     * Human-readable settlement name. Absent by default (PII risk).
     * Only included when `options.includeSettlementName === true`.
     */
    settlementName?: string;

    /**
     * ISO 8601 timestamp of when the share was created client-side.
     * Absent by default. Only included when `options.includeTimestamps === true`.
     */
    capturedAt?: string;

    /**
     * Map name (e.g. "Oasis"). Always absent in MVP — custom map names can
     * reveal the player's identity via custom file names.
     * Toggle planned for semana 11+.
     */
    mapName?: never;
  };

  /**
   * Computed analysis results. Includes the full output of each analysis module.
   * The raw WorldFile is never included — only derived metrics.
   */
  analysis: {
    /** Production/consumption balance per good. */
    production: ProductionBalance;
    /** Drought scenario predictions and current weather state. */
    drought: DroughtSummary;
    /** Power network analysis across all networks. */
    power: PowerSummary;
    /**
     * Postmortem analysis. null when the colony is alive.
     * Present only when `options.includePostmortem === true` AND postmortem is not null.
     */
    postmortem: Postmortem | null;
  };

  /**
   * Minimal map data for the 2D preview rendered in /s/[id].
   * Does NOT include the full WorldFile — only heights and coarse building buckets.
   */
  map: {
    width: number;
    height: number;
    /**
     * Flat heightmap array in row-major order (index = y*width + x).
     * Length === width * height.
     */
    heights: number[];
    /**
     * Building positions bucketed by kind. No entity ids, no template names.
     * Used to render a coarse map overview.
     */
    buildingPoints: ShareBuildingPoint[];
  };

  /**
   * The options the user selected in the ShareDialog.
   * Stored in the payload so the share page can display them accurately.
   */
  options: {
    /** Whether the settlement name was included in meta. Default: false. */
    includeSettlementName: boolean;
    /** Whether client-side timestamps were included. Default: false. */
    includeTimestamps: boolean;
    /**
     * Whether the postmortem analysis was included.
     * Automatically forced to false when postmortem input is null.
     * Default: true when postmortem is not null.
     */
    includePostmortem: boolean;
  };
}
