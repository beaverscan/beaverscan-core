// IdleBuildingGroup — server component.
// Shows a group of IdleBuilding[] sharing the same IdleCause.
// The title is i18n-resolved by the caller (server context).

import type { IdleBuilding, IdleCause } from "@/lib/timberborn/analysis/production/types";

type IdleBuildingGroupProps = {
  cause: IdleCause;
  /** Translated cause label — caller resolves via t(). */
  causeLabel: string;
  buildings: IdleBuilding[];
  /** i18n text for "count buildings" summary, e.g. "3 buildings". Caller resolves. */
  countLabel: string;
  /** i18n text for "+ N more" overflow, e.g. "+ 5 more". Caller resolves. Omit when ≤ MAX_VISIBLE. */
  moreLabel?: string;
};

const MAX_VISIBLE = 10;

/**
 * Card that groups idle buildings by cause.
 * Lists templateNames (max MAX_VISIBLE) with a "+ N more" overflow label.
 * Kept simple and server-friendly: no collapse toggle (spec).
 */
export function IdleBuildingGroup({
  causeLabel,
  buildings,
  countLabel,
  moreLabel,
}: IdleBuildingGroupProps): React.JSX.Element {
  const visible = buildings.slice(0, MAX_VISIBLE);
  const overflow = buildings.length - visible.length;

  return (
    <div
      style={{
        padding: "14px 16px",
        borderRadius: "var(--radius-card)",
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        boxShadow: "var(--shadow-elev)",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: "8px",
          marginBottom: "10px",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.875rem",
            fontWeight: 600,
            color: "var(--color-text)",
          }}
        >
          {causeLabel}
        </span>
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "0.75rem",
            color: "var(--color-text-muted)",
          }}
        >
          {countLabel}
        </span>
      </div>

      {/* Building list */}
      <ul
        role="list"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "6px",
          listStyle: "none",
          margin: 0,
          padding: 0,
        }}
      >
        {visible.map((b) => (
          <li key={b.entityId}>
            <span
              style={{
                display: "inline-block",
                padding: "2px 8px",
                borderRadius: "var(--radius-chip)",
                background: "var(--color-surface-elevated)",
                border: "1px solid var(--color-border)",
                fontFamily: "var(--font-mono)",
                fontSize: "0.75rem",
                color: "var(--color-text-muted)",
              }}
            >
              {b.templateName}
            </span>
          </li>
        ))}

        {overflow > 0 && moreLabel && (
          <li>
            <span
              style={{
                display: "inline-block",
                padding: "2px 8px",
                borderRadius: "var(--radius-chip)",
                fontFamily: "var(--font-mono)",
                fontSize: "0.75rem",
                color: "var(--color-text-muted)",
                fontStyle: "italic",
              }}
            >
              {moreLabel}
            </span>
          </li>
        )}
      </ul>
    </div>
  );
}
