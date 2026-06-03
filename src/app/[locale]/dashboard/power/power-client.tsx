"use client";

/**
 * PowerClient — client component for /dashboard/power.
 *
 * Design: insight-first layout (rework from week 7-8 blob graph to week 9-10 text-first).
 *
 * Sections rendered in order:
 *   1. Title + subtitle
 *   2. PowerBalanceBar hero panel (supply vs needs, headroom, capacity used)
 *   3. Drought resilience panel — only when variable supply > 0
 *   4. Networks accordion with three buckets:
 *        a. "In deficit" — open by default
 *        b. "At risk in drought" — collapsed
 *        c. "Healthy" — collapsed
 *      Each bucket shows up to MAX_ROWS_PER_BUCKET rows; rest hidden behind
 *      a "Show N more" button to keep DOM size bounded.
 *   5. SR-only accessible table listing ALL networks (moved from PowerNetworkGraph).
 *
 * PowerNetworkGraph (D3 force graph) is NOT rendered here — it does not scale
 * to hundreds of networks. The component file is kept because it has tests and
 * can be referenced by other consumers. Decision: remove from page only.
 *
 * Aggregate derivations (no new analysis fields):
 *   - constantSupply = Σ network.droughtImpact.totalOutputUnderDrought
 *   - variableSupply = totalOutput - constantSupply
 *   - droughtHeadroom = constantSupply - totalInput
 *   - capacityUsedPct = min(100, round(totalInput / totalOutput * 100))
 *   - headroom = totalOutput - totalInput
 *   - bucket counts via networks[].hasDeficit + droughtImpact.hasDeficitUnderDrought
 *
 * Hook ordering: all hooks called unconditionally (React rules).
 */

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { FolderOpen, Zap, ChevronDown, ChevronRight } from "lucide-react";
import { useWorldResult, useWorldStatus } from "@/hooks/use-world";
import { EmptyState } from "@/components/ui-beaverscan/empty-state";
import { SeverityChip } from "@/components/ui-beaverscan/severity-chip";
import { PowerBalanceBar } from "@/components/ui-beaverscan/power-balance-bar";
import { computePowerSummary } from "@/lib/timberborn/analysis/power";
import type { PowerNetwork, PowerNetworkNode, PowerNodeKind } from "@/lib/timberborn/analysis/power";
import type { Severity } from "@/lib/timberborn/analysis/production/types";
import type { WorldFile } from "@/lib/timberborn/types";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MAX_ROWS_PER_BUCKET = 50;

// ---------------------------------------------------------------------------
// Analysis runner
// ---------------------------------------------------------------------------

function runPowerAnalysis(world: WorldFile | null) {
  if (world === null) return null;
  return computePowerSummary(world);
}

// ---------------------------------------------------------------------------
// KindChip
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
// NetworkRow (expand/collapse with node table)
// ---------------------------------------------------------------------------

type NetworkRowProps = {
  network: PowerNetwork;
  networkLabel: string;
  nodesCountLabel: string;
  kindLabels: Record<PowerNodeKind, string>;
  columnLabels: {
    building: string;
    type: string;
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

  // Mini supply/demand bar
  const supplyPct =
    network.totalOutput > 0
      ? Math.min(100, Math.round((network.totalInput / network.totalOutput) * 100))
      : 100;

  const barColor = network.hasDeficit
    ? "var(--color-danger)"
    : "var(--color-accent)";

  return (
    <div
      style={{
        borderRadius: "var(--radius-card)",
        border: `1px solid ${network.hasDeficit ? "var(--color-danger)" : "var(--color-border)"}`,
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
          gap: "10px",
          padding: "12px 16px",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        {expanded ? (
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            aria-hidden
            style={{ flexShrink: 0, color: "var(--color-text-muted)" }}
          />
        ) : (
          <ChevronRight
            size={16}
            strokeWidth={1.5}
            aria-hidden
            style={{ flexShrink: 0, color: "var(--color-text-muted)" }}
          />
        )}

        <span
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.875rem",
            fontWeight: 600,
            color: "var(--color-text)",
            flex: "1 1 auto",
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {networkLabel}
        </span>

        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "0.75rem",
            color: "var(--color-text-muted)",
            flexShrink: 0,
          }}
        >
          {nodesCountLabel}
        </span>

        {/* Mini supply/demand bar */}
        <div
          style={{
            width: "60px",
            height: "6px",
            borderRadius: "var(--radius-pill)",
            background: "color-mix(in srgb, var(--color-border) 60%, transparent)",
            overflow: "hidden",
            flexShrink: 0,
          }}
          aria-hidden
        >
          <div
            style={{
              height: "100%",
              width: `${supplyPct}%`,
              borderRadius: "var(--radius-pill)",
              background: barColor,
            }}
          />
        </div>

        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "0.8125rem",
            color: "var(--color-text-muted)",
            flexShrink: 0,
          }}
        >
          {network.totalOutput}/{network.totalInput} hp
        </span>

        <SeverityChip severity={network.hasDeficit ? "critical" : "ok"}>
          {network.hasDeficit ? chipCriticalLabel : chipOkLabel}
        </SeverityChip>
      </button>

      {/* Expanded node table */}
      {expanded && (
        <div style={{ borderTop: "1px solid var(--color-border)", overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontFamily: "var(--font-sans)",
              fontSize: "0.8125rem",
            }}
          >
            <thead>
              <tr style={{ background: "var(--color-surface-elevated, var(--color-bg))" }}>
                {[
                  columnLabels.building,
                  columnLabels.type,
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
// NetworkBucket — accordion bucket with capped row rendering
// ---------------------------------------------------------------------------

type BucketKind = "deficit" | "droughtRisk" | "healthy";

type NetworkBucketProps = {
  bucketKind: BucketKind;
  networks: PowerNetwork[];
  /** All networks in this bucket, for the global index offset */
  globalOffset: number;
  headingLabel: string;
  totalOutputHp: number;
  defaultOpen: boolean;
  kindLabels: Record<PowerNodeKind, string>;
  columnLabels: {
    building: string;
    type: string;
    output: string;
    input: string;
  };
  chipOkLabel: string;
  chipCriticalLabel: string;
  networkLabelTemplate: (index: number, id: string) => string;
  nodesCountLabelTemplate: (count: number) => string;
  showMoreLabel: (count: number) => string;
};

function NetworkBucket({
  bucketKind,
  networks,
  globalOffset,
  headingLabel,
  totalOutputHp,
  defaultOpen,
  kindLabels,
  columnLabels,
  chipOkLabel,
  chipCriticalLabel,
  networkLabelTemplate,
  nodesCountLabelTemplate,
  showMoreLabel,
}: NetworkBucketProps): React.JSX.Element {
  const [open, setOpen] = useState(defaultOpen);
  const [showAll, setShowAll] = useState(false);

  if (networks.length === 0) return <></>;

  const bucketSeverity: Severity =
    bucketKind === "deficit"
      ? "critical"
      : bucketKind === "droughtRisk"
        ? "warning"
        : "ok";

  const headingColor =
    bucketKind === "deficit"
      ? "var(--color-danger)"
      : bucketKind === "droughtRisk"
        ? "var(--color-warning)"
        : "var(--color-accent)";

  const visible = showAll ? networks : networks.slice(0, MAX_ROWS_PER_BUCKET);
  const remaining = networks.length - MAX_ROWS_PER_BUCKET;

  return (
    <div
      style={{
        borderRadius: "var(--radius-card)",
        border: "1px solid var(--color-border)",
        background: "var(--color-surface)",
        overflow: "hidden",
      }}
    >
      {/* Bucket header */}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "14px 16px",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        {open ? (
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            aria-hidden
            style={{ flexShrink: 0, color: "var(--color-text-muted)" }}
          />
        ) : (
          <ChevronRight
            size={16}
            strokeWidth={1.5}
            aria-hidden
            style={{ flexShrink: 0, color: "var(--color-text-muted)" }}
          />
        )}

        <span
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.9375rem",
            fontWeight: 600,
            color: headingColor,
            flex: "1 1 auto",
          }}
        >
          {headingLabel}
        </span>

        {/* Aggregate hp for healthy bucket */}
        {bucketKind === "healthy" && totalOutputHp > 0 && (
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.8125rem",
              color: "var(--color-text-muted)",
              flexShrink: 0,
            }}
          >
            {totalOutputHp} hp
          </span>
        )}

        <SeverityChip severity={bucketSeverity}>
          {String(networks.length)}
        </SeverityChip>
      </button>

      {/* Bucket content */}
      {open && (
        <div
          style={{
            borderTop: "1px solid var(--color-border)",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
            padding: "12px",
          }}
        >
          {visible.map((network, idx) => (
            <NetworkRow
              key={network.id}
              network={network}
              networkLabel={networkLabelTemplate(globalOffset + idx + 1, network.id)}
              nodesCountLabel={nodesCountLabelTemplate(network.nodes.length)}
              kindLabels={kindLabels}
              columnLabels={columnLabels}
              chipOkLabel={chipOkLabel}
              chipCriticalLabel={chipCriticalLabel}
            />
          ))}

          {/* "Show N more" button */}
          {!showAll && remaining > 0 && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              style={{
                marginTop: "4px",
                padding: "8px 16px",
                borderRadius: "var(--radius-chip)",
                border: "1px solid var(--color-border)",
                background: "transparent",
                fontFamily: "var(--font-sans)",
                fontSize: "0.875rem",
                color: "var(--color-text-muted)",
                cursor: "pointer",
                textAlign: "center",
              }}
            >
              {showMoreLabel(remaining)}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// DroughtResiliencePanel
// ---------------------------------------------------------------------------

type DroughtResiliencePanelProps = {
  totalInput: number;
  constantSupply: number;
  variableSupply: number;
  networksAtRiskCount: number;
  labels: {
    heading: string;
    variableDropLabel: string;
    constantSupplyLabel: string;
    headroomLabel: string;
    networksAtRisk: string;
    statusOk: string;
    statusTight: string;
    statusDeficit: string;
    barNormal: string;
    barDrought: string;
  };
};

function DroughtResiliencePanel({
  totalInput,
  constantSupply,
  variableSupply,
  networksAtRiskCount,
  labels,
}: DroughtResiliencePanelProps): React.JSX.Element {
  const droughtHeadroom = constantSupply - totalInput;
  const isDeficit = droughtHeadroom < 0;
  const tightThreshold = totalInput * 0.15;
  const isTight = !isDeficit && droughtHeadroom < tightThreshold;

  const panelSeverity: Severity = isDeficit ? "critical" : isTight ? "warning" : "ok";
  const statusLabel = isDeficit
    ? labels.statusDeficit
    : isTight
      ? labels.statusTight
      : labels.statusOk;

  // Normal bar: totalInput / (totalInput + variableSupply) as fill — shows what
  // share of needs the constant supply covers under normal conditions.
  const normalTotal = constantSupply > 0 ? constantSupply : totalInput;
  const normalFill = normalTotal > 0 ? Math.min(100, Math.round((totalInput / normalTotal) * 100)) : 100;

  // Drought bar: needs vs constant-only supply
  const droughtFill =
    constantSupply > 0
      ? Math.min(100, Math.round((totalInput / constantSupply) * 100))
      : 100;

  const droughtBarColor = isDeficit
    ? "var(--color-danger)"
    : isTight
      ? "var(--color-warning)"
      : "var(--color-accent)";

  return (
    <div
      style={{
        padding: "20px 24px",
        borderRadius: "var(--radius-card)",
        background: "var(--color-surface)",
        border: `1px solid ${isDeficit ? "var(--color-danger)" : isTight ? "var(--color-warning)" : "var(--color-border)"}`,
        boxShadow: "var(--shadow-elev)",
      }}
    >
      {/* Heading + status chip */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "16px",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.6875rem",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--color-text-muted)",
          }}
        >
          {labels.heading}
        </p>
        <SeverityChip severity={panelSeverity}>{statusLabel}</SeverityChip>
      </div>

      {/* Variable drop notice */}
      <p
        style={{
          fontFamily: "var(--font-sans)",
          fontSize: "0.875rem",
          color: "var(--color-warning)",
          fontWeight: 500,
          marginBottom: "16px",
        }}
      >
        {labels.variableDropLabel}
      </p>

      {/* Comparative bars */}
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {/* Normal */}
        <div>
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "0.75rem",
              color: "var(--color-text-muted)",
              marginBottom: "4px",
            }}
          >
            {labels.barNormal} — {constantSupply + variableSupply} hp supply / {totalInput} hp needs
          </p>
          <div
            style={{
              height: "8px",
              borderRadius: "var(--radius-pill)",
              background: "color-mix(in srgb, var(--color-border) 60%, transparent)",
              overflow: "hidden",
            }}
            aria-hidden
          >
            <div
              style={{
                height: "100%",
                width: `${normalFill}%`,
                borderRadius: "var(--radius-pill)",
                background: "var(--color-accent)",
                transition: "width 400ms ease",
              }}
            />
          </div>
        </div>

        {/* Drought */}
        <div>
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "0.75rem",
              color: "var(--color-text-muted)",
              marginBottom: "4px",
            }}
          >
            {labels.barDrought} — {constantSupply} hp supply / {totalInput} hp needs
          </p>
          <div
            style={{
              height: "8px",
              borderRadius: "var(--radius-pill)",
              background: "color-mix(in srgb, var(--color-border) 60%, transparent)",
              overflow: "hidden",
            }}
            aria-hidden
          >
            <div
              style={{
                height: "100%",
                width: `${droughtFill}%`,
                borderRadius: "var(--radius-pill)",
                background: droughtBarColor,
                transition: "width 400ms ease",
              }}
            />
          </div>
        </div>
      </div>

      {/* Headroom + networks at risk */}
      <div
        style={{
          display: "flex",
          gap: "24px",
          marginTop: "12px",
          flexWrap: "wrap",
          fontFamily: "var(--font-mono)",
          fontSize: "0.8125rem",
          color: "var(--color-text-muted)",
        }}
      >
        <span>
          {labels.headroomLabel}:{" "}
          <strong
            style={{
              color: isDeficit ? "var(--color-danger)" : isTight ? "var(--color-warning)" : "var(--color-accent)",
            }}
          >
            {droughtHeadroom > 0 ? `+${droughtHeadroom}` : droughtHeadroom} hp
          </strong>
        </span>
        {networksAtRiskCount > 0 && (
          <span
            style={{ color: isDeficit ? "var(--color-danger)" : "var(--color-warning)" }}
          >
            {labels.networksAtRisk}
          </span>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function PowerClient(): React.JSX.Element {
  const t = useTranslations("dashboard.power");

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
        cta={{ label: t("emptyCta"), href: "/" }}
      />
    );
  }

  if (powerSummary.networks.length === 0) {
    return (
      <EmptyState
        icon={Zap}
        title={t("emptyTitle")}
        body={t("emptyBody")}
        cta={{ label: t("emptyCta"), href: "/" }}
      />
    );
  }

  const { networks, totalOutput, totalInput } = powerSummary;

  // ── Aggregate derivations (client-only, no new analysis fields) ──────────

  // Power balance
  const headroom = totalOutput - totalInput;
  const capacityUsedPct =
    totalOutput > 0
      ? Math.min(100, Math.round((totalInput / totalOutput) * 100))
      : null;

  // Drought aggregates
  // constantSupply = sum of each network's drought-safe output (constant producers only)
  const constantSupply = networks.reduce(
    (sum, n) => sum + n.droughtImpact.totalOutputUnderDrought,
    0
  );
  const variableSupply = totalOutput - constantSupply;
  const hasVariableProducers = variableSupply > 0;

  const networksAtRiskCount = networks.filter(
    (n) => n.droughtImpact.hasDeficitUnderDrought
  ).length;

  // ── Network buckets ──────────────────────────────────────────────────────
  // Sort by deficit descending then by totalOutput descending within each bucket.
  const deficitNetworks = networks
    .filter((n) => n.hasDeficit)
    .sort((a, b) => b.deficit - a.deficit || b.totalOutput - a.totalOutput);

  const droughtRiskNetworks = networks
    .filter((n) => !n.hasDeficit && n.droughtImpact.hasDeficitUnderDrought)
    .sort((a, b) => b.totalOutput - a.totalOutput);

  const healthyNetworks = networks
    .filter((n) => !n.hasDeficit && !n.droughtImpact.hasDeficitUnderDrought)
    .sort((a, b) => b.totalOutput - a.totalOutput);

  const healthyTotalOutput = healthyNetworks.reduce((s, n) => s + n.totalOutput, 0);

  // Kind labels
  const kindLabels: Record<PowerNodeKind, string> = {
    "producer-constant": t("node.kind.producer-constant"),
    "producer-variable": t("node.kind.producer-variable"),
    consumer: t("node.kind.consumer"),
  };

  const columnLabels = {
    building: t("columnBuilding"),
    type: t("columnType"),
    output: t("columnOutput"),
    input: t("columnInput"),
  };

  // Helper: generate network label by sequential index within the page
  const networkLabelTemplate = (index: number, _id: string) =>
    t("network.label", { index, id: _id });

  const nodesCountLabelTemplate = (count: number) =>
    t("network.nodesCount", { count });

  const showMoreLabel = (count: number) =>
    t("bucketsShowMore", { count });

  // Running offset for sequential network numbering across buckets
  const droughtRiskOffset = deficitNetworks.length;
  const healthyOffset = deficitNetworks.length + droughtRiskNetworks.length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      {/* 1. Page title */}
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

      {/* 2. Power balance hero */}
      <PowerBalanceBar
        totalOutput={totalOutput}
        totalInput={totalInput}
        capacityUsedPct={capacityUsedPct}
        headroom={headroom}
        labels={{
          heading: t("balance.heading"),
          supply: t("balance.supply"),
          needs: t("balance.needs"),
          capacityUsed: t("balance.capacityUsed", {
            pct: capacityUsedPct ?? 0,
          }),
          headroomLabel: t("balance.headroomLabel"),
          headroomHp: t("balance.headroomHp", { hp: Math.abs(headroom) }),
          statusHealthy: t("balance.statusHealthy"),
          statusDeficit: t("balance.statusDeficit"),
          supplyUnit: t("balance.supplyUnit"),
          needsUnit: t("balance.needsUnit"),
        }}
      />

      {/* 3. Drought resilience — only when variable producers exist */}
      {hasVariableProducers && (
        <DroughtResiliencePanel
          totalInput={totalInput}
          constantSupply={constantSupply}
          variableSupply={variableSupply}
          networksAtRiskCount={networksAtRiskCount}
          labels={{
            heading: t("drought.heading"),
            variableDropLabel: t("drought.variableDropLabel", {
              hp: variableSupply,
            }),
            constantSupplyLabel: t("drought.constantSupplyLabel"),
            headroomLabel: t("drought.headroomLabel"),
            networksAtRisk: t("drought.networksAtRisk", {
              count: networksAtRiskCount,
            }),
            statusOk: t("drought.statusOk"),
            statusTight: t("drought.statusTight"),
            statusDeficit: t("drought.statusDeficit"),
            barNormal: t("drought.barNormal"),
            barDrought: t("drought.barDrought"),
          }}
        />
      )}

      {/* 4. Networks accordion */}
      <section aria-label={t("networksHeading")}>
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1.125rem",
            fontWeight: 600,
            color: "var(--color-text)",
            marginBottom: "4px",
          }}
        >
          {t("networksHeading")}
        </h2>

        {/* Summary line */}
        <p
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "0.8125rem",
            color: "var(--color-text-muted)",
            marginBottom: "16px",
          }}
        >
          {t("networksSummary", { total: networks.length })}
          {deficitNetworks.length > 0 && (
            <span
              style={{
                marginLeft: "8px",
                color: "var(--color-danger)",
                fontWeight: 600,
              }}
            >
              {deficitNetworks.length} deficit
            </span>
          )}
          {droughtRiskNetworks.length > 0 && (
            <span
              style={{
                marginLeft: "8px",
                color: "var(--color-warning)",
                fontWeight: 600,
              }}
            >
              {droughtRiskNetworks.length} drought-risk
            </span>
          )}
          {healthyNetworks.length > 0 && (
            <span
              style={{
                marginLeft: "8px",
                color: "var(--color-accent)",
                fontWeight: 600,
              }}
            >
              {healthyNetworks.length} healthy
            </span>
          )}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {/* Bucket: In deficit — open by default */}
          <NetworkBucket
            bucketKind="deficit"
            networks={deficitNetworks}
            globalOffset={0}
            headingLabel={t("bucketsDeficit", { count: deficitNetworks.length })}
            totalOutputHp={0}
            defaultOpen={deficitNetworks.length > 0}
            kindLabels={kindLabels}
            columnLabels={columnLabels}
            chipOkLabel={t("chipOk")}
            chipCriticalLabel={t("chipCritical")}
            networkLabelTemplate={networkLabelTemplate}
            nodesCountLabelTemplate={nodesCountLabelTemplate}
            showMoreLabel={showMoreLabel}
          />

          {/* Bucket: At risk in drought — collapsed */}
          <NetworkBucket
            bucketKind="droughtRisk"
            networks={droughtRiskNetworks}
            globalOffset={droughtRiskOffset}
            headingLabel={t("bucketsDroughtRisk", { count: droughtRiskNetworks.length })}
            totalOutputHp={0}
            defaultOpen={false}
            kindLabels={kindLabels}
            columnLabels={columnLabels}
            chipOkLabel={t("chipOk")}
            chipCriticalLabel={t("chipCritical")}
            networkLabelTemplate={networkLabelTemplate}
            nodesCountLabelTemplate={nodesCountLabelTemplate}
            showMoreLabel={showMoreLabel}
          />

          {/* Bucket: Healthy — collapsed */}
          <NetworkBucket
            bucketKind="healthy"
            networks={healthyNetworks}
            globalOffset={healthyOffset}
            headingLabel={t("bucketsHealthy", { count: healthyNetworks.length })}
            totalOutputHp={healthyTotalOutput}
            defaultOpen={false}
            kindLabels={kindLabels}
            columnLabels={columnLabels}
            chipOkLabel={t("chipOk")}
            chipCriticalLabel={t("chipCritical")}
            networkLabelTemplate={networkLabelTemplate}
            nodesCountLabelTemplate={nodesCountLabelTemplate}
            showMoreLabel={showMoreLabel}
          />
        </div>
      </section>

      {/* 5. SR-only accessible table — full list for screen readers */}
      <table className="sr-only">
        <caption>{t("srTable.caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("srTable.colNetwork")}</th>
            <th scope="col">{t("srTable.colNodes")}</th>
            <th scope="col">{t("srTable.colOutput")}</th>
            <th scope="col">{t("srTable.colInput")}</th>
            <th scope="col">{t("srTable.colDeficit")}</th>
          </tr>
        </thead>
        <tbody>
          {networks.map((net, idx) => (
            <tr key={net.id}>
              <td>{t("network.label", { index: idx + 1, id: net.id })}</td>
              <td>{net.nodes.length}</td>
              <td>{net.totalOutput}</td>
              <td>{net.totalInput}</td>
              <td>{net.hasDeficit ? net.deficit : 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
