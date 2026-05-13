// ProductionTable — server component.
// Full table of ProductionBalance[] entries.
// Reutilizes BalanceRow per entry. Column headers are i18n-resolved by the caller.

import { BalanceRow } from "./balance-row";
import type { ProductionBalance } from "@/lib/timberborn/analysis/production/types";

type ColumnLabels = {
  good: string;
  production: string;
  consumption: string;
  net: string;
  stock: string;
  daysLeft: string;
};

type ProductionTableProps = {
  balances: ProductionBalance[];
  /** Pre-resolved column header labels. Caller resolves via t(). */
  columns: ColumnLabels;
};

/**
 * Renders a responsive production/consumption table.
 * Desktop: 6-column header + BalanceRow per entry.
 * Mobile: each BalanceRow renders its own stacked card layout.
 */
export function ProductionTable({
  balances,
  columns,
}: ProductionTableProps): React.JSX.Element {
  if (balances.length === 0) {
    return (
      <p
        style={{
          fontSize: "0.875rem",
          color: "var(--color-text-muted)",
          fontFamily: "var(--font-sans)",
          padding: "12px 0",
        }}
      >
        —
      </p>
    );
  }

  return (
    <div>
      {/* Column headers — desktop only (sm+) */}
      <div
        className="hidden sm:grid"
        style={{
          gridTemplateColumns: "8fr 1fr 1fr 1fr 1fr 1fr",
          padding: "4px 12px",
          marginBottom: "4px",
        }}
        aria-hidden
      >
        {[
          { key: "good", label: columns.good, align: "left" },
          { key: "production", label: columns.production, align: "right" },
          { key: "consumption", label: columns.consumption, align: "right" },
          { key: "net", label: columns.net, align: "right" },
          { key: "stock", label: columns.stock, align: "right" },
          { key: "daysLeft", label: columns.daysLeft, align: "right" },
        ].map((col) => (
          <div
            key={col.key}
            style={{
              fontSize: "0.6875rem",
              fontWeight: 600,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--color-text-muted)",
              textAlign: col.align as "left" | "right",
            }}
          >
            {col.label}
          </div>
        ))}
      </div>

      {/* Rows */}
      <div
        role="list"
        aria-label={columns.good}
        style={{ display: "flex", flexDirection: "column", gap: "4px" }}
      >
        {balances.map((b) => (
          <div role="listitem" key={b.goodId}>
            <BalanceRow
              good={{ id: b.goodId, displayName: b.goodId }}
              production={b.productionPerDay}
              consumption={b.consumptionPerDay}
              net={b.netPerDay}
              daysUntilDepletion={b.daysUntilEmpty}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
