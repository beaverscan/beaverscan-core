"use client";

// ProductionToggleZero — client component.
// Toggle "Hide goods with zero activity" with useState.
// Keyboard navigable (native checkbox).
// Passes the current hide-zero state to its children via a render-prop.

import { useState } from "react";

type ProductionToggleZeroProps = {
  /** Label text, pre-resolved by caller via t(). */
  label: string;
  /** Render-prop: children receives the current hideZero boolean. */
  children: (hideZero: boolean) => React.ReactNode;
};

/**
 * Controlled toggle that gates zero-activity goods visibility.
 * Default: hidden (hideZero = true) as per spec.
 */
export function ProductionToggleZero({
  label,
  children,
}: ProductionToggleZeroProps): React.JSX.Element {
  const [hideZero, setHideZero] = useState(true);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Toggle row */}
      <label
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
          cursor: "pointer",
          userSelect: "none",
        }}
      >
        <input
          type="checkbox"
          checked={hideZero}
          onChange={(e) => setHideZero(e.target.checked)}
          style={{
            width: "16px",
            height: "16px",
            accentColor: "var(--color-primary)",
            cursor: "pointer",
          }}
          className="focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:outline-none"
        />
        <span
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.875rem",
            color: "var(--color-text-muted)",
          }}
        >
          {label}
        </span>
      </label>

      {/* Table content */}
      {children(hideZero)}
    </div>
  );
}
