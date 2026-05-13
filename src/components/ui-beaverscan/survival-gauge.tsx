// SurvivalGauge — server component.
// Horizontal SVG gauge bar showing survival margin.
// Gradient: danger (red) → warning (orange) → accent (green).
// Marker position derived from clampedPct.
// Respects prefers-reduced-motion via CSS media query (no JS animation).

import { clampPct, gaugeColor, marginToSeverity } from "./_utils";

type SurvivalGaugeProps = {
  /**
   * Margin percentage. Positive = surplus, negative = deficit.
   * The gauge maps [-100, 100] to [0, 100] fill position.
   * Values outside that range are clamped.
   */
  marginPct: number | null;
  /** Translated aria-label for the gauge. */
  ariaLabel: string;
};

const GAUGE_WIDTH = 360;
const GAUGE_HEIGHT = 20;
const TRACK_HEIGHT = 10;
const TRACK_Y = (GAUGE_HEIGHT - TRACK_HEIGHT) / 2;
const MARKER_RADIUS = 7;

/** Maps marginPct (clamped to [-100, 100]) to a 0-100% fill ratio. */
function marginToFillPct(marginPct: number | null): number {
  if (marginPct === null) return 50;
  // Map [-100, +100] onto [0, 100] linearly.
  const clamped = Math.max(-100, Math.min(100, marginPct));
  return (clamped + 100) / 2;
}

/**
 * Horizontal survival gauge.
 * Left = critical (red), right = safe (green).
 * Marker indicates current margin.
 */
export function SurvivalGauge({
  marginPct,
  ariaLabel,
}: SurvivalGaugeProps): React.JSX.Element {
  const fillPct = marginToFillPct(marginPct);
  const markerX = clampPct(fillPct) / 100 * GAUGE_WIDTH;
  const severity = marginToSeverity(marginPct);
  const markerColor = gaugeColor(marginPct);

  // Display value: clamp to [-100, +100] for label, show "+" for positives.
  const displayValue =
    marginPct === null
      ? "—"
      : marginPct >= 0
        ? `+${Math.round(Math.min(marginPct, 100))}%`
        : `${Math.round(Math.max(marginPct, -100))}%`;

  return (
    <div
      role="img"
      aria-label={`${ariaLabel}: ${displayValue}`}
      style={{ display: "flex", flexDirection: "column", gap: "8px" }}
    >
      {/* Label row */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: "8px",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "2rem",
            fontWeight: 600,
            color: markerColor,
            letterSpacing: "-0.02em",
            // Reduced-motion: skip the color transition
            // (gauge has no entry animation — no JS transition needed)
          }}
        >
          {displayValue}
        </span>
        <span
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.8125rem",
            color: "var(--color-text-muted)",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
          aria-hidden
        >
          {severity}
        </span>
      </div>

      {/* SVG track */}
      <svg
        width="100%"
        viewBox={`0 0 ${GAUGE_WIDTH} ${GAUGE_HEIGHT}`}
        aria-hidden
        style={{ display: "block", overflow: "visible" }}
      >
        <defs>
          <linearGradient id="gauge-gradient" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="var(--color-danger)" />
            <stop offset="50%" stopColor="var(--color-warning)" />
            <stop offset="100%" stopColor="var(--color-accent)" />
          </linearGradient>
        </defs>

        {/* Track (full gradient background) */}
        <rect
          x={0}
          y={TRACK_Y}
          width={GAUGE_WIDTH}
          height={TRACK_HEIGHT}
          rx={TRACK_HEIGHT / 2}
          fill="url(#gauge-gradient)"
          opacity={0.25}
        />

        {/* Filled portion (up to marker, same gradient but full opacity) */}
        <rect
          x={0}
          y={TRACK_Y}
          width={markerX}
          height={TRACK_HEIGHT}
          rx={TRACK_HEIGHT / 2}
          fill="url(#gauge-gradient)"
        />

        {/* Marker circle */}
        <circle
          cx={markerX}
          cy={GAUGE_HEIGHT / 2}
          r={MARKER_RADIUS}
          fill="var(--color-surface)"
          stroke={markerColor}
          strokeWidth={2.5}
        />
      </svg>
    </div>
  );
}
