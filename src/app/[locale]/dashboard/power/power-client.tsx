"use client";

/**
 * PowerClient — client component for /dashboard/power.
 *
 * Reads the Zustand world store, runs power analysis in a useMemo,
 * and renders: hero metrics, power network graph, network list, drought impact.
 *
 * Hook ordering: all hooks are called unconditionally (React rules).
 * The useMemo receives null when the world is not loaded.
 */

import { useMemo, useState } from "react";
import { useTranslations, useFormatter } from "next-intl";
import { FolderOpen, Zap, ChevronDown, ChevronRight, AlertTriangle } from "lucide-react";
import { useWorldResult, useWorldStatus } from "@/hooks/use-world";
import { EmptyState } from "@/components/ui-beaverscan/empty-state";
import { MetricCard } from "@/components/ui-beaverscan/metric-card";
import { SeverityChip } from "@/components/ui-beaverscan/severity-chip";
import { PowerNetworkGraph } from "@/components/ui-beaverscan/power-network-graph";
import { computePowerSummary } from "@/lib/timberborn/analysis/power";
import type { PowerNetwork, PowerNetworkNode, PowerNodeKind } from "@/lib/timberborn/analysis/power";
import type { WorldFile } from "@/lib/timberborn/types";
import type { Locale } from "@/i18n/routing";

function runPowerAnalysis(world: WorldFile | null) {
  if (world === null) return null;
  return computePowerSummary(world);
}

// ---------------------------------------------------------------------------
// Kind chip
// ---------------------------------------------------------------------------

type KindChipProps = {
  kind: PowerNodeKind;
  label: string;
};

function KindChip({ kind, label }: KindChipProps): React.JSX.Element {
  const colors: Record<PowerNodeKind, { color: string; bg: string }> = {
    "producer-constant": {
      color: "var(--color-primary)",
      bg: "color-mix(in srgb, var(--color-primary) 12%, transparent)",
    },
    "producer-variable": {
      color: "var(--color-secondary)",
      bg: "color-mix(in srgb, var(--color-secondary) 12%, transparent)",
    },
    consumer: {
      color: "var(--color-warning)",
      bg: "color-mix(in srgb, var(--color-warning) 12%, transparent)",
    },
  };

  const { color, bg } = colors[kind];

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: "var(--radius-pill)",
        background: bg,
        color,
        fontFamily: "var(--font-sans)",
        fontSize: "0.6875rem",
        fontWeight: 500,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Network row (expand/collapse)
// ---------------------------------------------------------------------------

type NetworkRowProps = {
  network: PowerNetwork;
  networkLabel: string;
  nodesCountLabel: string;
  kindLabels: Record<PowerNodeKind, string>;
  columnLabels: {
    templateName: string;
    kind: string;
    output: string;
    input: string;
  };
  chipOkLabel: string;
  chipCriticalLabel: string;
};

function NetworkRow({
  network,
  networkLabel,
  nodesCountLabel,
  kindLabels,
  columnLabels,
  chipOkLabel,
  chipCriticalLabel,
}: NetworkRowProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      style={{
        borderRadius: "var(--radius-card)",
        border: "1px solid var(--color-border)",
        background: "var(--color-surface)",
        overflow: "hidden",
      }}
    >
      {/* Header row */}
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          padding: "14px 16px",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        {expanded ? (
          <ChevronDown size={16} strokeWidth={1.5} aria-hidden style={{ flexShrink: 0, color: "var(--color-text-muted)" }} />
        ) : (
          <ChevronRight size={16} strokeWidth={1.5} aria-hidden style={{ flexShrink: 0, color: "var(--color-text-muted)" }} />
        )}

        <span
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.875rem",
            fontWeight: 600,
            color: "var(--color-text)",
            flex: "1 1 auto",
          }}
        >
          {networkLabel}
        </span>

        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "0.75rem",
            color: "var(--color-text-muted)",
          }}
        >
          {nodesCountLabel}
        </span>

        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "0.8125rem",
            color: "var(--color-text-muted)",
          }}
        >
          {network.totalOutput} / {network.totalInput} hp
        </span>

        <SeverityChip severity={network.hasDeficit ? "critical" : "ok"}>
          {network.hasDeficit ? chipCriticalLabel : chipOkLabel}
        </SeverityChip>
      </button>

      {/* Expanded node table */}
      {expanded && (
        <div
          style={{
            borderTop: "1px solid var(--color-border)",
            overflowX: "auto",
          }}
        >
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontFamily: "var(--font-sans)",
              fontSize: "0.8125rem",
            }}
          >
            <thead>
              <tr
                style={{
                  background: "var(--color-surface-elevated, var(--color-bg))",
                }}
              >
                {[
                  columnLabels.templateName,
                  columnLabels.kind,
                  columnLabels.output,
                  columnLabels.input,
                ].map((col, i) => (
                  <th
                    key={col}
                    scope="col"
                    style={{
                      padding: "8px 16px",
                      textAlign: i >= 2 ? "right" : "left",
                      fontSize: "0.6875rem",
                      fontWeight: 600,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      color: "var(--color-text-muted)",
                    }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {network.nodes.map((node: PowerNetworkNode) => (
                <tr
                  key={node.entityId}
                  style={{ borderTop: "1px solid var(--color-border)" }}
                >
                  <td
                    style={{
                      padding: "8px 16px",
                      color: "var(--color-text)",
                      fontFamily: "var(--font-mono)",
                      fontSize: "0.8125rem",
                    }}
                  >
                    {/* Humanize CamelCase template name */}
                    {node.templateName.replace(/([A-Z])/g, " $1").trim()}
                  </td>
                  <td style={{ padding: "8px 16px" }}>
                    <KindChip kind={node.kind} label={kindLabels[node.kind]} />
                  </td>
                  <td
                    style={{
                      padding: "8px 16px",
                      textAlign: "right",
                      fontFamily: "var(--font-mono)",
                      color: node.output > 0 ? "var(--color-accent)" : "var(--color-text-muted)",
                    }}
                  >
                    {node.output > 0 ? `+${node.output}` : "—"}
                  </td>
                  <td
                    style={{
                      padding: "8px 16px",
                      textAlign: "right",
                      fontFamily: "var(--font-mono)",
                      color: node.input > 0 ? "var(--color-danger)" : "var(--color-text-muted)",
                    }}
                  >
                    {node.input > 0 ? `-${node.input}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Drought impact card
// ---------------------------------------------------------------------------

type DroughtImpactCardProps = {
  title: string;
  body: string;
  totalOutputUnderDrought: number;
  deficitUnderDrought: number;
};

function DroughtImpactCard({
  title,
  body,
  totalOutputUnderDrought,
  deficitUnderDrought,
}: DroughtImpactCardProps): React.JSX.Element {
  return (
    <div
      role="note"
      style={{
        display: "flex",
        gap: "12px",
        padding: "16px 20px",
        borderRadius: "var(--radius-card)",
        border: "1px solid var(--color-warning)",
        background: "color-mix(in srgb, var(--color-warning) 8%, var(--color-surface))",
      }}
    >
      <AlertTriangle
        size={20}
        strokeWidth={1.5}
        aria-hidden
        style={{ color: "var(--color-warning)", flexShrink: 0, marginTop: "2px" }}
      />
      <div>
        <p
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "0.9375rem",
            fontWeight: 600,
            color: "var(--color-text)",
            marginBottom: "4px",
          }}
        >
          {title}
        </p>
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.875rem",
            color: "var(--color-text-muted)",
            lineHeight: "1.5",
          }}
        >
          {body}
        </p>
        <div
          style={{
            display: "flex",
            gap: "24px",
            marginTop: "10px",
            fontFamily: "var(--font-mono)",
            fontSize: "0.8125rem",
          }}
        >
          <span style={{ color: "var(--color-text-muted)" }}>
            Output under drought:{" "}
            <strong style={{ color: "var(--color-text)" }}>
              {totalOutputUnderDrought} hp
            </strong>
          </span>
          <span style={{ color: "var(--color-text-muted)" }}>
            Net deficit:{" "}
            <strong
              style={{
                color: deficitUnderDrought > 0 ? "var(--color-danger)" : "var(--color-accent)",
              }}
            >
              {deficitUnderDrought > 0 ? `+${deficitUnderDrought}` : deficitUnderDrought} hp
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function PowerClient(): React.JSX.Element {
  const t = useTranslations("dashboard.power");
  const fmt = useFormatter();

  const status = useWorldStatus();
  const result = useWorldResult();

  const world = result?.world ?? null;
  const powerSummary = useMemo(() => runPowerAnalysis(world), [world]);

  // All hooks called unconditionally above. Guards below.
  if (status !== "ready" || result === null || powerSummary === null) {
    return (
      <EmptyState
        icon={FolderOpen}
        title={t("emptyTitle")}
        body={t("emptyBody")}
        cta={{ label: t("emptyTitle"), href: "/" }}
      />
    );
  }

  if (powerSummary.networks.length === 0) {
    return (
      <EmptyState
        icon={Zap}
        title={t("emptyTitle")}
        body={t("emptyBody")}
        cta={{ label: t("emptyTitle"), href: "/" }}
      />
    );
  }

  const { networks, totalOutput, totalInput, deficit } = powerSummary;

  // Capacity used (%), capped at 100
  const capacityUsedPct =
    totalOutput > 0
      ? Math.min(100, Math.round((totalInput / totalOutput) * 100))
      : null;

  // Aggregate drought impact across all networks
  const totalOutputUnderDrought = networks.reduce(
    (sum, n) => sum + n.droughtImpact.totalOutputUnderDrought,
    0
  );
  const totalDeficitUnderDrought = networks.reduce(
    (sum, n) => sum + Math.max(0, n.droughtImpact.deficitUnderDrought),
    0
  );
  const totalVariableCount = networks.reduce(
    (sum, n) => sum + n.droughtImpact.variableNodeCount,
    0
  );
  const networksAffected = networks.filter(
    (n) => n.droughtImpact.hasDeficitUnderDrought
  ).length;

  const kindLabels: Record<PowerNodeKind, string> = {
    "producer-constant": t("node.kind.producer-constant"),
    "producer-variable": t("node.kind.producer-variable"),
    consumer: t("node.kind.consumer"),
  };

  // locale is not available from result — use a safe default for MetricCard
  const locale = "en" as Locale;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      {/* Page title */}
      <div>
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1.5rem",
            fontWeight: 600,
            color: "var(--color-text)",
            letterSpacing: "-0.01em",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <Zap
            size={22}
            strokeWidth={1.5}
            aria-hidden
            style={{ color: "var(--color-warning)" }}
          />
          {t("title")}
        </h1>
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.9375rem",
            color: "var(--color-text-muted)",
            marginTop: "4px",
          }}
        >
          {t("subtitle")}
        </p>
      </div>

      {/* Hero: 4 MetricCards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
          gap: "16px",
        }}
      >
        <MetricCard
          label={t("metrics.totalOutput")}
          value={fmt.number(totalOutput)}
          sublabel="hp"
          icon={Zap}
          locale={locale}
        />
        <MetricCard
          label={t("metrics.totalInput")}
          value={fmt.number(totalInput)}
          sublabel="hp"
          icon={Zap}
          locale={locale}
        />
        <MetricCard
          label={t("metrics.deficit")}
          value={deficit > 0 ? fmt.number(deficit) : "0"}
          sublabel="hp"
          icon={Zap}
          delta={
            deficit > 0
              ? { value: deficit, sign: "negative" }
              : { value: 0, sign: "positive" }
          }
          locale={locale}
        />
        <MetricCard
          label={t("metrics.capacityUsed")}
          value={capacityUsedPct !== null ? `${capacityUsedPct}%` : "—"}
          icon={Zap}
          locale={locale}
        />
      </div>

      {/* Power network graph */}
      <section aria-label={t("networkGraph.ariaSummary")}>
        <PowerNetworkGraph
          networks={networks}
          kindLabels={kindLabels}
          ariaSummaryLabel={t("networkGraph.ariaSummary")}
        />
      </section>

      {/* Networks list */}
      <section aria-label={t("networksHeading")}>
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1.125rem",
            fontWeight: 600,
            color: "var(--color-text)",
            marginBottom: "12px",
          }}
        >
          {t("networksHeading")}
        </h2>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {networks.map((network, idx) => (
            <NetworkRow
              key={network.id}
              network={network}
              networkLabel={t("network.label", { index: idx + 1, id: network.id })}
              nodesCountLabel={t("network.nodesCount", { count: network.nodes.length })}
              kindLabels={kindLabels}
              columnLabels={{
                templateName: "Building",
                kind: "Type",
                output: "Output (hp)",
                input: "Input (hp)",
              }}
              chipOkLabel={t("chipOk")}
              chipCriticalLabel={t("chipCritical")}
            />
          ))}
        </div>
      </section>

      {/* Drought impact */}
      {totalVariableCount > 0 && (
        <section aria-label={t("droughtImpact.title")}>
          <h2
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "1.125rem",
              fontWeight: 600,
              color: "var(--color-text)",
              marginBottom: "12px",
            }}
          >
            {t("droughtImpact.title")}
          </h2>
          <DroughtImpactCard
            title={t("droughtImpact.title")}
            body={t("droughtImpact.body", {
              variableCount: totalVariableCount,
              deficitUnderDrought: totalDeficitUnderDrought,
              networksAffected,
            })}
            totalOutputUnderDrought={totalOutputUnderDrought}
            deficitUnderDrought={totalDeficitUnderDrought}
          />
        </section>
      )}
    </div>
  );
}
