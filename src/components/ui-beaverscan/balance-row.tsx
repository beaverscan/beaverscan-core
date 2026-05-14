import type { LucideIcon } from "lucide-react";

/**
 * BalanceRow — server component stub.
 *
 * @stub
 * This component is a rendering stub awaiting the analysis-engineer in weeks 5-6.
 * All numeric inputs (production, consumption, net, daysUntilDepletion) are
 * expected to come from analysis/production.ts once that module is implemented.
 * The caller should pass placeholder zeros / nulls until then.
 *
 * Layout (desktop): single table row with 12-column proportional grid.
 *   - Name column  (8/12): icon + displayName
 *   - Production   (1/12): monospace, no color
 *   - Consumption  (1/12): monospace, no color
 *   - Net          (1/12): color-coded (positive=accent, negative=danger, zero=muted)
 *   - Days         (1/12): "∞" when null and net >= 0; "0d" when null and net < 0
 *
 * Layout (mobile, ≤767px): stacked vertical layout with inline labels.
 *
 * Hover: background shifts to --color-surface-elevated.
 *
 * Days display rules (render-only — actual computation deferred to analysis-engineer):
 *   - null + net >= 0 → "∞"  (surplus or balanced, no depletion)
 *   - null + net < 0  → "0d" (deficit but depletion day unknown — treated as urgent)
 *   - number          → "<n>d"
 */

type BalanceRowGood = {
  id: string;
  displayName: string;
  icon?: LucideIcon;
};

type BalanceRowProps = {
  good: BalanceRowGood;
  production: number;
  consumption: number;
  net: number;
  daysUntilDepletion: number | null;
};

// Rounds to at most 2 decimals and strips trailing zeros so integers stay
// integer-looking (e.g. 1664 → "1664", 219.8974... → "219.9", 320 → "320").
function fmtNumber(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/\.?0+$/, "");
}

function formatDays(days: number | null, net: number): string {
  if (days === null) {
    return net >= 0 ? "∞" : "0d";
  }
  return `${fmtNumber(days)}d`;
}

function netColor(net: number): string {
  if (net > 0) return "var(--color-accent)";
  if (net < 0) return "var(--color-danger)";
  return "var(--color-text-muted)";
}

function netPrefix(net: number): string {
  if (net > 0) return "+";
  return "";
}

const MONO: React.CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: "0.875rem",
};

export function BalanceRow({
  good,
  production,
  consumption,
  net,
  daysUntilDepletion,
}: BalanceRowProps): React.JSX.Element {
  const Icon = good.icon;
  const daysDisplay = formatDays(daysUntilDepletion, net);

  return (
    <>
      {/*
       * Desktop layout (sm+): 12-column grid mimicking a table row.
       * Hidden on mobile — the stacked version below takes over.
       */}
      <div
        className="hidden sm:grid balance-row-desktop"
        style={{
          gridTemplateColumns: "8fr 1fr 1fr 1fr 1fr",
          alignItems: "center",
          padding: "10px 12px",
          borderRadius: "var(--radius-chip)",
        }}
      >
        {/* Name */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "0.875rem",
            fontWeight: 500,
            color: "var(--color-text)",
          }}
        >
          {Icon && (
            <Icon
              size={16}
              strokeWidth={1.5}
              aria-hidden
              style={{ color: "var(--color-text-muted)", flexShrink: 0 }}
            />
          )}
          <span>{good.displayName}</span>
        </div>

        {/* Production */}
        <div style={{ ...MONO, color: "var(--color-text-muted)", textAlign: "right" }}>
          {fmtNumber(production)}
        </div>

        {/* Consumption */}
        <div style={{ ...MONO, color: "var(--color-text-muted)", textAlign: "right" }}>
          {fmtNumber(consumption)}
        </div>

        {/* Net */}
        <div
          style={{
            ...MONO,
            color: netColor(net),
            fontWeight: 500,
            textAlign: "right",
          }}
        >
          {netPrefix(net)}{fmtNumber(net)}
        </div>

        {/* Days */}
        <div
          style={{
            ...MONO,
            color: daysUntilDepletion === null && net >= 0
              ? "var(--color-accent)"
              : daysUntilDepletion === null && net < 0
                ? "var(--color-danger)"
                : "var(--color-text-muted)",
            textAlign: "right",
          }}
        >
          {daysDisplay}
        </div>
      </div>

      {/*
       * Mobile layout (< sm): stacked card-style row with inline labels.
       * Shown only on mobile — hidden on sm+.
       */}
      <div
        className="sm:hidden"
        style={{
          padding: "12px",
          borderRadius: "var(--radius-chip)",
          background: "var(--color-surface-elevated)",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        {/* Header: icon + displayName */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "0.875rem",
            fontWeight: 600,
            color: "var(--color-text)",
          }}
        >
          {Icon && (
            <Icon
              size={16}
              strokeWidth={1.5}
              aria-hidden
              style={{ color: "var(--color-text-muted)", flexShrink: 0 }}
            />
          )}
          <span>{good.displayName}</span>
        </div>

        {/* Stats grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, 1fr)",
            gap: "4px 12px",
          }}
        >
          <MobileStat label="Production" value={fmtNumber(production)} />
          <MobileStat label="Consumption" value={fmtNumber(consumption)} />
          <MobileStat
            label="Net"
            value={`${netPrefix(net)}${fmtNumber(net)}`}
            valueColor={netColor(net)}
          />
          <MobileStat
            label="Days left"
            value={daysDisplay}
            valueColor={
              daysUntilDepletion === null && net >= 0
                ? "var(--color-accent)"
                : daysUntilDepletion === null && net < 0
                  ? "var(--color-danger)"
                  : "var(--color-text-muted)"
            }
          />
        </div>
      </div>
    </>
  );
}

/** Internal helper for the mobile stat display. Not exported. */
function MobileStat({
  label,
  value,
  valueColor = "var(--color-text)",
}: {
  label: string;
  value: string;
  valueColor?: string;
}): React.JSX.Element {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1px" }}>
      <span
        style={{
          fontSize: "0.6875rem",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "var(--color-text-muted)",
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: "0.875rem",
          fontWeight: 500,
          color: valueColor,
        }}
      >
        {value}
      </span>
    </div>
  );
}
