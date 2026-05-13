// Shared pure helpers for ui-beaverscan presentational components.
// No business logic — only formatting and color derivation.
// No imports from analysis/ or world/ (UI layer only).

import type { Severity } from "@/lib/timberborn/analysis/production/types";

// ---------------------------------------------------------------------------
// Severity → color / border tokens
// ---------------------------------------------------------------------------

export function severityColor(severity: Severity): string {
  switch (severity) {
    case "ok":
      return "var(--color-accent)";
    case "warning":
      return "var(--color-warning)";
    case "critical":
      return "var(--color-danger)";
  }
}

export function severityBg(severity: Severity): string {
  switch (severity) {
    case "ok":
      return "color-mix(in srgb, var(--color-accent) 12%, transparent)";
    case "warning":
      return "color-mix(in srgb, var(--color-warning) 12%, transparent)";
    case "critical":
      return "color-mix(in srgb, var(--color-danger) 12%, transparent)";
  }
}

// ---------------------------------------------------------------------------
// Number formatting
// ---------------------------------------------------------------------------

/**
 * Formats a production/consumption rate for display.
 * Max 1 decimal digit, trims trailing zeros.
 * e.g. 48 → "48", 4.5 → "4.5", 0.33 → "0.3"
 */
export function formatRate(value: number): string {
  if (value === 0) return "0";
  const rounded = Math.round(value * 10) / 10;
  return String(rounded);
}

/**
 * Formats a stock value — integer if whole, max 1 decimal otherwise.
 */
export function formatStock(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return (Math.round(value * 10) / 10).toFixed(1);
}

/**
 * Returns the worst marginPct from an array of nullable margins.
 * "Worst" = smallest value (most negative wins).
 * Returns null when all values are null.
 */
export function worstMargin(
  margins: Array<number | null>
): number | null {
  let worst: number | null = null;
  for (const m of margins) {
    if (m === null) continue;
    if (worst === null || m < worst) worst = m;
  }
  return worst;
}

/**
 * Derives a Severity from a marginPct value.
 * >= 50 → ok, 0–50 → warning, < 0 → critical.
 */
export function marginToSeverity(marginPct: number | null): Severity {
  if (marginPct === null) return "warning";
  if (marginPct >= 50) return "ok";
  if (marginPct >= 0) return "warning";
  return "critical";
}

/**
 * Returns the gauge fill color based on the worst margin.
 * Matches the survival gauge gradient spec.
 */
export function gaugeColor(marginPct: number | null): string {
  return severityColor(marginToSeverity(marginPct));
}

/**
 * Clamps a 0-100 percentage to [0, 100].
 */
export function clampPct(value: number): number {
  return Math.min(100, Math.max(0, value));
}
