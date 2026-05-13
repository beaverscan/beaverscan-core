"use client";

/**
 * SurvivalClient — client component for /dashboard/survival.
 *
 * Reads the Zustand world store, runs drought analysis in a useMemo,
 * and renders: gauge hero + 3 scenario cards + 30-day stock projection.
 *
 * Hook ordering: all hooks are called unconditionally (React rules).
 * The useMemo receives null when the world is not loaded.
 */

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { FolderOpen, Droplets } from "lucide-react";
import { useWorldResult, useWorldStatus } from "@/hooks/use-world";
import { EmptyState } from "@/components/ui-beaverscan/empty-state";
import { VersionBanner } from "@/components/ui-beaverscan/version-banner";
import { SurvivalGauge } from "@/components/ui-beaverscan/survival-gauge";
import { ScenarioCard } from "@/components/ui-beaverscan/scenario-card";
import { StockTimelineChart } from "@/components/ui-beaverscan/stock-timeline-chart";
import {
  classifyDroughtScenario,
  projectSurvival,
  projectStock30Days,
} from "@/lib/timberborn/analysis/drought";
import {
  computeProductionBalance,
  createCatalogPort as createProductionCatalogPort,
} from "@/lib/timberborn/analysis/production";
import { worstMargin } from "@/components/ui-beaverscan/_utils";
import { shouldShowVersionBanner } from "@/lib/timberborn/parser/version";
import type { WorldFile } from "@/lib/timberborn/types";
import type { ScenarioKind } from "@/lib/timberborn/analysis/drought/types";

const SCENARIO_ORDER: ScenarioKind[] = ["short", "long", "badtide"];

function runDroughtAnalysis(world: WorldFile | null) {
  if (world === null) return null;
  const productionCatalog = createProductionCatalogPort();

  // classifyDroughtScenario does not require a catalog port.
  const droughtSummary = classifyDroughtScenario(world);
  const survival = projectSurvival(world);
  const balance = computeProductionBalance(world, productionCatalog);
  const stockTimeline = projectStock30Days(world, balance);

  return { droughtSummary, survival, stockTimeline };
}

export function SurvivalClient(): React.JSX.Element {
  const t = useTranslations("dashboard.survival");

  const status = useWorldStatus();
  const result = useWorldResult();

  // All hooks called unconditionally.
  const world = result?.world ?? null;
  const analysis = useMemo(() => runDroughtAnalysis(world), [world]);

  // ── Empty / not-ready state ──────────────────────────────────────────────
  if (status !== "ready" || result === null || analysis === null) {
    return (
      <EmptyState
        icon={FolderOpen}
        title={t("empty.title")}
        body={t("empty.body")}
        cta={{ label: t("empty.cta"), href: "/" }}
      />
    );
  }

  // ── Ready state ──────────────────────────────────────────────────────────
  const { version } = result;
  const { survival, stockTimeline } = analysis;

  // Worst margin across all scenarios and resources.
  const allMargins = SCENARIO_ORDER.flatMap((k) => [
    survival[k].waterMarginPct,
    survival[k].foodMarginPct,
  ]);
  const worst = worstMargin(allMargins);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      {/* VersionBanner */}
      {shouldShowVersionBanner(version) && (
        <VersionBanner versionInfo={version} />
      )}

      {/* Page title + gauge hero */}
      <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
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
          <Droplets
            size={22}
            strokeWidth={1.5}
            aria-hidden
            style={{ color: "var(--color-secondary)" }}
          />
          {t("title")}
        </h1>

        {/* Gauge — worst margin across all 3 scenarios */}
        <div
          style={{
            padding: "20px 24px",
            borderRadius: "var(--radius-card)",
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            boxShadow: "var(--shadow-elev)",
            maxWidth: "480px",
          }}
        >
          <SurvivalGauge marginPct={worst} ariaLabel={t("gauge.aria")} />
        </div>
      </div>

      {/* 3 Scenario cards */}
      <section aria-label={t("title")}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: "16px",
          }}
        >
          {SCENARIO_ORDER.map((kind) => {
            const scenario = survival[kind];
            const scenarioWorst = worstMargin([
              scenario.waterMarginPct,
              scenario.foodMarginPct,
            ]);
            const margin = scenarioWorst ?? 0;

            // Severity label: show collapse day if negative margin, else "Safe".
            const severityLabel =
              margin < 0
                ? `${t("collapseDay")} ${scenario.waterCollapseDay ?? scenario.foodCollapseDay ?? "?"}`
                : t("collapseSafe");

            return (
              <ScenarioCard
                key={kind}
                scenario={scenario}
                labels={{
                  title: `${t(`scenarios.${kind as "short" | "long" | "badtide"}`)} (${scenario.lengthDays} ${t("scenarioLength")})`,
                  water: t("water"),
                  food: t("food"),
                  needed: t("needed"),
                  current: t("current"),
                  margin: t("margin"),
                  collapseDay: t("collapseDay"),
                  collapseSafe: t("collapseSafe"),
                  severityLabel,
                }}
              />
            );
          })}
        </div>
      </section>

      {/* 30-day stock projection */}
      <section>
        <StockTimelineChart
          data={stockTimeline}
          labels={{
            axisDay: t("timelineAxisDay"),
            axisStock: t("timelineAxisStock"),
            water: t("water"),
            food: t("food"),
            title: t("timelineTitle"),
          }}
        />
      </section>
    </div>
  );
}
