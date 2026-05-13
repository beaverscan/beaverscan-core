// Value Objects for the production bounded context.
// Language: ProductionBalance, IdleBuilding, IdleCause, Recommendation, Severity.

/** Visual severity level for UI chips and highlighting. */
export type Severity = "ok" | "warning" | "critical";

/** Per-building contribution to a good's production balance. */
export interface ProductionBalanceBuilding {
  entityId: string;
  templateName: string;
  /** Units of the good produced per day by this building. */
  contributionPerDay: number;
}

/**
 * Production/consumption balance for a single good.
 * Includes all buildings that produce or consume it, current stock, and derived metrics.
 */
export interface ProductionBalance {
  goodId: string;
  /** Total units produced per day across all contributing buildings. */
  productionPerDay: number;
  /** Total units consumed per day (buildings as inputs + per-capita population demand). */
  consumptionPerDay: number;
  /** productionPerDay - consumptionPerDay. Positive = surplus, negative = deficit. */
  netPerDay: number;
  /** Sum of this good across all entity inventories in the save. */
  currentStock: number;
  /**
   * Days until stock is depleted at current net rate.
   * null when netPerDay >= 0 (no depletion).
   * Otherwise: max(0, currentStock / -netPerDay).
   */
  daysUntilEmpty: number | null;
  /** Buildings that contribute production to this good. */
  contributingBuildings: ProductionBalanceBuilding[];
  /**
   * ok    — netPerDay >= 0.
   * warning  — netPerDay < 0 AND daysUntilEmpty > 5.
   * critical — netPerDay < 0 AND daysUntilEmpty <= 5.
   */
  severity: Severity;
}

/**
 * Reason a building is considered idle / not contributing to production.
 * Prioritized: paused > no-power > no-worker > no-input > no-recipe.
 */
export type IdleCause =
  | "no-worker"
  | "no-input"
  | "no-power"
  | "no-recipe"
  | "paused";

/** A building that is not producing anything and why. */
export interface IdleBuilding {
  entityId: string;
  templateName: string;
  cause: IdleCause;
}

/**
 * An actionable recommendation for the player.
 * Uses i18n keys + params instead of final strings.
 * The UI layer (next-intl) resolves the key to a translated string.
 */
export interface Recommendation {
  /**
   * i18n key, e.g. "dashboard.production.recommendations.criticalShortage".
   * See analysis/production/index.ts for the full list of keys produced.
   */
  i18nKey: string;
  /**
   * Interpolation params for next-intl.
   * Only primitive types (string | number | boolean) to stay serializable.
   */
  params: Readonly<Record<string, string | number | boolean>>;
  severity: Severity;
}
