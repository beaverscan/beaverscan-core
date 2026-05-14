// Value Objects for the postmortem bounded context.
// Language: DeathHypothesisKind, EventSource, DeathTimelineEvent, DeathHypothesis,
//           PostmortemRecommendation, Postmortem, CrisisSignal.

/**
 * Discriminates between the hypothesized causes of colony collapse.
 * Scored and ranked by hypothesizeCauses.
 */
export type DeathHypothesisKind =
  | "starvation"
  | "thirst"
  | "badtide"
  | "power-collapse"
  | "mass-leave";

/**
 * Indicates whether a timeline event is derived directly from save state
 * or estimated retroactively from snapshot data.
 *
 * Decision Q-C: UI should visually distinguish 'derived' vs 'estimated' events.
 *   - 'derived'  — based on fields directly readable from the save (e.g. DayNightCycle.DayNumber).
 *   - 'estimated' — calculated retroactively (e.g. "food likely depleted ~N days ago").
 */
export type EventSource = "derived" | "estimated";

/** A single event on the colony death timeline. */
export interface DeathTimelineEvent {
  /** Colony day this event occurred or is estimated to have occurred. */
  day: number;
  kind:
    | "colonyStart"
    | "droughtStart"
    | "badtideStart"
    | "foodDepleted"
    | "waterDepleted"
    | "populationCollapse"
    | "currentDay";
  /** Whether this event is read directly from save or estimated from snapshot deltas. */
  source: EventSource;
  /** Contextual key-value data for UI display. Values must be serializable primitives. */
  details: Readonly<Record<string, string | number>>;
}

/**
 * A scored hypothesis for why the colony died or is in crisis.
 * Hypotheses are ranked by score descending.
 */
export interface DeathHypothesis {
  kind: DeathHypothesisKind;
  /** Score 0-100 (higher = more evidence supports this hypothesis). */
  score: number;
  /** Sub-key i18n key, e.g. "hypotheses.starvation". */
  i18nKey: string;
  /** Interpolation params for next-intl. Only primitive types. */
  params: Readonly<Record<string, string | number | boolean>>;
}

/**
 * A postmortem recommendation for the player.
 * Uses i18n sub-keys + params instead of final strings.
 */
export interface PostmortemRecommendation {
  /** Sub-key i18n key, e.g. "recommendations.buildMoreFarms". */
  i18nKey: string;
  /** Interpolation params for next-intl. Only primitive types. */
  params: Readonly<Record<string, string | number | boolean>>;
}

/**
 * Full postmortem analysis for a colony.
 * Only meaningful (isDead=true) when population.total === 0 (decision Q-B).
 */
export interface Postmortem {
  /** True when population.total === 0. */
  isDead: boolean;
  /** Colony day at the time of the save (null if DayNightCycle unavailable). */
  finalDay: number | null;
  /** Total population at save time (0 when colony is dead). */
  finalPopulation: number;
  /** Timeline events sorted ascending by day. */
  timeline: DeathTimelineEvent[];
  /** Cause hypotheses sorted descending by score. */
  hypotheses: DeathHypothesis[];
  recommendations: PostmortemRecommendation[];
}

/**
 * Crisis signal for the UI banner (decision Q-B).
 * Does NOT require population=0; fires on severe food/water shortage.
 * The UI uses this for a warning banner without auto-redirect.
 */
export interface CrisisSignal {
  hasCrisis: boolean;
  /** Good IDs of critical food or water goods (severity=critical). */
  criticalGoods: string[];
  /** Minimum daysUntilEmpty across all critical goods. null if none or all have stock. */
  estimatedDaysToCollapse: number | null;
}
