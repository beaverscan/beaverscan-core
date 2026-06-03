// ScenarioCard — server component.
// Displays a single ScenarioProjection (short / long / badtide).
// Severity derived from the worst margin (water vs food).

import type { ScenarioProjection } from "@/lib/timberborn/analysis/drought/types";
import { SeverityChip } from "./severity-chip";
import { worstMargin, marginToSeverity, severityColor, formatStock } from "./_utils";

type ScenarioLabels = {
  /** Scenario title, e.g. "Short drought (8 days)". Caller resolves. */
  title: string;
  water: string;
  food: string;
  needed: string;
  current: string;
  margin: string;
  collapseDay: string;
  collapseSafe: string;
  /** Chip label for the severity level. */
  severityLabel: string;
};

type ScenarioCardProps = {
  scenario: ScenarioProjection;
  labels: ScenarioLabels;
};

const MONO: React.CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: "0.8125rem",
};

function pctDisplay(pct: number | null): string {
  if (pct === null) return "—";
  const sign = pct >= 0 ? "+" : "";
  return `${sign}${Math.round(pct)}%`;
}

function dayDisplay(day: number | null, safeLabel: string): string {
  if (day === null) return safeLabel;
  return String(day);
}

function StatRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}): React.JSX.Element {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: "8px",
        padding: "4px 0",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <span
        style={{
          fontFamily: "var(--font-sans)",
          fontSize: "0.8125rem",
          color: "var(--color-text-muted)",
        }}
      >
        {label}
      </span>
      <span
        style={{
          ...MONO,
          fontWeight: 500,
          color: valueColor ?? "var(--color-text)",
        }}
      >
        {value}
      </span>
    </div>
  );
}

/**
 * Card showing a drought scenario projection.
 * Border-left color indicates scenario severity.
 */
export function ScenarioCard({
  scenario,
  labels,
}: ScenarioCardProps): React.JSX.Element {
  const worst = worstMargin([scenario.waterMarginPct, scenario.foodMarginPct]);
  const severity = marginToSeverity(worst);
  const borderColor = severityColor(severity);

  return (
    <div
      style={{
        padding: "16px",
        borderRadius: "var(--radius-card)",
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        borderLeft: `4px solid ${borderColor}`,
        boxShadow: "var(--shadow-elev)",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <h3
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1rem",
            fontWeight: 600,
            color: "var(--color-text)",
            lineHeight: "1.4",
          }}
        >
          {labels.title}
        </h3>
        <SeverityChip severity={severity}>{labels.severityLabel}</SeverityChip>
      </div>

      {/* Water stats */}
      <div>
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.75rem",
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.07em",
            color: "var(--color-secondary)",
            marginBottom: "4px",
          }}
        >
          {labels.water}
        </p>
        <StatRow
          label={labels.needed}
          value={formatStock(scenario.waterNeeded)}
        />
        <StatRow
          label={labels.current}
          value={formatStock(scenario.currentWater)}
        />
        <StatRow
          label={labels.margin}
          value={pctDisplay(scenario.waterMarginPct)}
          valueColor={
            scenario.waterMarginPct === null
              ? "var(--color-text-muted)"
              : scenario.waterMarginPct >= 50
                ? "var(--color-accent)"
                : scenario.waterMarginPct >= 0
                  ? "var(--color-warning)"
                  : "var(--color-danger)"
          }
        />
        <StatRow
          label={labels.collapseDay}
          value={dayDisplay(scenario.waterCollapseDay, labels.collapseSafe)}
          valueColor={
            scenario.waterCollapseDay !== null
              ? "var(--color-danger)"
              : "var(--color-accent)"
          }
        />
      </div>

      {/* Food stats */}
      <div>
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.75rem",
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.07em",
            color: "var(--color-accent)",
            marginBottom: "4px",
          }}
        >
          {labels.food}
        </p>
        <StatRow
          label={labels.needed}
          value={formatStock(scenario.foodNeeded)}
        />
        <StatRow
          label={labels.current}
          value={formatStock(scenario.currentFood)}
        />
        <StatRow
          label={labels.margin}
          value={pctDisplay(scenario.foodMarginPct)}
          valueColor={
            scenario.foodMarginPct === null
              ? "var(--color-text-muted)"
              : scenario.foodMarginPct >= 50
                ? "var(--color-accent)"
                : scenario.foodMarginPct >= 0
                  ? "var(--color-warning)"
                  : "var(--color-danger)"
          }
        />
        <StatRow
          label={labels.collapseDay}
          value={dayDisplay(scenario.foodCollapseDay, labels.collapseSafe)}
          valueColor={
            scenario.foodCollapseDay !== null
              ? "var(--color-danger)"
              : "var(--color-accent)"
          }
        />
      </div>
    </div>
  );
}
