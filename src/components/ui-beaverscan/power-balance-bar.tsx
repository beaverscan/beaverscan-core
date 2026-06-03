/**
 * PowerBalanceBar — reusable hero panel for the Power dashboard.
 *
 * Renders a cohesive supply-vs-needs panel:
 *   - Supply (totalOutput hp) and Needs (totalInput hp) figures.
 *   - A horizontal bar fill = capacityUsedPct (capped at 100).
 *   - Headroom chip (green = healthy, red = deficit).
 *
 * Presentational only. All text comes from caller-supplied labels so
 * this component never imports useTranslations directly.
 *
 * Respects prefers-reduced-motion: the bar fill transition is guarded
 * by a CSS media query in globals.css (transition-duration → 0.01ms).
 */

import type { Severity } from "@/lib/timberborn/analysis/production/types";
import { severityColor, severityBg } from "./_utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PowerBalanceBarLabels {
  heading: string;
  supply: string;
  needs: string;
  /** e.g. "42% used" — fully interpolated by caller */
  capacityUsed: string;
  headroomLabel: string;
  /** e.g. "+240 hp" or "-40 hp" — fully interpolated by caller */
  headroomHp: string;
  statusHealthy: string;
  statusDeficit: string;
  supplyUnit: string;
  needsUnit: string;
}

export interface PowerBalanceBarProps {
  totalOutput: number;
  totalInput: number;
  /** 0–100, already capped. null when totalOutput === 0. */
  capacityUsedPct: number | null;
  /** totalOutput - totalInput. Negative = deficit. */
  headroom: number;
  labels: PowerBalanceBarLabels;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function PowerBalanceBar({
  totalOutput,
  totalInput,
  capacityUsedPct,
  headroom,
  labels,
}: PowerBalanceBarProps): React.JSX.Element {
  const isDeficit = headroom < 0;
  const statusSeverity: Severity = isDeficit ? "critical" : "ok";
  const statusLabel = isDeficit ? labels.statusDeficit : labels.statusHealthy;
  const fillPct = capacityUsedPct ?? 0;

  // Bar color: green when supply > need, red when at/over capacity
  const barColor = isDeficit
    ? "var(--color-danger)"
    : fillPct >= 90
      ? "var(--color-warning)"
      : "var(--color-accent)";

  return (
    <div
      style={{
        padding: "20px 24px",
        borderRadius: "var(--radius-card)",
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        boxShadow: "var(--shadow-elev)",
      }}
    >
      {/* Section heading */}
      <p
        style={{
          fontFamily: "var(--font-sans)",
          fontSize: "0.6875rem",
          fontWeight: 600,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "var(--color-text-muted)",
          marginBottom: "16px",
        }}
      >
        {labels.heading}
      </p>

      {/* Supply / Needs figures */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: "16px",
          marginBottom: "12px",
          flexWrap: "wrap",
        }}
      >
        {/* Supply */}
        <div>
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "0.75rem",
              color: "var(--color-text-muted)",
              marginBottom: "2px",
            }}
          >
            {labels.supply}
          </p>
          <p
            aria-label={`${labels.supply}: ${totalOutput} ${labels.supplyUnit}`}
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "2rem",
              fontWeight: 500,
              letterSpacing: "-0.02em",
              color: "var(--color-accent)",
              lineHeight: "1",
            }}
          >
            {totalOutput}
            <span
              style={{
                fontSize: "0.875rem",
                color: "var(--color-text-muted)",
                marginLeft: "4px",
                fontWeight: 400,
              }}
            >
              {labels.supplyUnit}
            </span>
          </p>
        </div>

        {/* Status badge + headroom */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {/* Headroom */}
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.8125rem",
              color: isDeficit ? "var(--color-danger)" : "var(--color-text-muted)",
            }}
          >
            {labels.headroomLabel}:{" "}
            <strong
              style={{
                color: isDeficit ? "var(--color-danger)" : "var(--color-accent)",
              }}
            >
              {headroom > 0 ? `+${headroom}` : headroom} hp
            </strong>
          </span>

          {/* Status chip */}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "3px 10px",
              borderRadius: "var(--radius-pill)",
              background: severityBg(statusSeverity),
              color: severityColor(statusSeverity),
              fontFamily: "var(--font-sans)",
              fontSize: "0.75rem",
              fontWeight: 600,
              whiteSpace: "nowrap",
            }}
          >
            {statusLabel}
          </span>
        </div>

        {/* Needs */}
        <div style={{ textAlign: "right" }}>
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "0.75rem",
              color: "var(--color-text-muted)",
              marginBottom: "2px",
            }}
          >
            {labels.needs}
          </p>
          <p
            aria-label={`${labels.needs}: ${totalInput} ${labels.needsUnit}`}
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "2rem",
              fontWeight: 500,
              letterSpacing: "-0.02em",
              color: isDeficit ? "var(--color-danger)" : "var(--color-text)",
              lineHeight: "1",
            }}
          >
            {totalInput}
            <span
              style={{
                fontSize: "0.875rem",
                color: "var(--color-text-muted)",
                marginLeft: "4px",
                fontWeight: 400,
              }}
            >
              {labels.needsUnit}
            </span>
          </p>
        </div>
      </div>

      {/* Progress bar */}
      <div
        role="progressbar"
        aria-valuenow={fillPct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={labels.capacityUsed}
        style={{
          height: "10px",
          borderRadius: "var(--radius-pill)",
          background: "color-mix(in srgb, var(--color-border) 60%, transparent)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${fillPct}%`,
            borderRadius: "var(--radius-pill)",
            background: barColor,
            transition: "width 400ms ease",
          }}
        />
      </div>

      {/* Bar caption */}
      <p
        style={{
          marginTop: "6px",
          fontFamily: "var(--font-mono)",
          fontSize: "0.75rem",
          color: "var(--color-text-muted)",
          textAlign: "right",
        }}
      >
        {labels.capacityUsed}
      </p>
    </div>
  );
}
