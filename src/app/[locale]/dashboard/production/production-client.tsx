"use client";

/**
 * ProductionClient — client component for /dashboard/production.
 *
 * Reads the Zustand world store, runs production analysis in a useMemo,
 * and renders the full production/consumption dashboard.
 *
 * Architecture: this is the client adapter; the server shell (page.tsx)
 * calls setRequestLocale and wraps in AppShell.
 *
 * Hook ordering: all hooks are called unconditionally (React rules). The
 * useMemo receives null when the world is not loaded and returns null early.
 */

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { FolderOpen, Factory } from "lucide-react";
import { useWorldResult, useWorldStatus } from "@/hooks/use-world";
import { EmptyState } from "@/components/ui-beaverscan/empty-state";
import { VersionBanner } from "@/components/ui-beaverscan/version-banner";
import { RecommendationCard } from "@/components/ui-beaverscan/recommendation-card";
import { ProductionTable } from "@/components/ui-beaverscan/production-table";
import { ProductionToggleZero } from "@/components/ui-beaverscan/production-toggle-zero";
import { IdleBuildingGroup } from "@/components/ui-beaverscan/idle-building-group";
import {
  computeProductionBalance,
  detectIdleBuildings,
  suggestRecommendations,
  createCatalogPort,
} from "@/lib/timberborn/analysis/production";
import type { IdleCause, Recommendation } from "@/lib/timberborn/analysis/production/types";
import type { WorldFile } from "@/lib/timberborn/types";
import { shouldShowVersionBanner } from "@/lib/timberborn/parser/version";

const IDLE_CAUSE_ORDER: IdleCause[] = [
  "paused",
  "no-power",
  "no-worker",
  "no-input",
  "no-recipe",
];

const MAX_RECOMMENDATIONS = 3;

/** Returns true when a balance entry has zero production, consumption and stock. */
function isZeroActivity(b: {
  productionPerDay: number;
  consumptionPerDay: number;
  currentStock: number;
}): boolean {
  return (
    b.productionPerDay === 0 &&
    b.consumptionPerDay === 0 &&
    b.currentStock === 0
  );
}

function runAnalysis(world: WorldFile | null) {
  if (world === null) return null;
  const catalog = createCatalogPort();
  const balance = computeProductionBalance(world, catalog);
  const idle = detectIdleBuildings(world, catalog);
  const recommendations = suggestRecommendations(balance, idle);
  return { balance, idle, recommendations };
}

export function ProductionClient(): React.JSX.Element {
  const t = useTranslations("dashboard.production");
  const tEmpty = useTranslations("emptyState");

  const status = useWorldStatus();
  const result = useWorldResult();

  // All hooks must be called unconditionally.
  const world = result?.world ?? null;
  const analysis = useMemo(() => runAnalysis(world), [world]);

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
  const { balance, idle, recommendations } = analysis;

  // Sort recommendations by severity: critical first, then warning, then ok.
  const sortedRecs: Recommendation[] = [...recommendations].sort((a, b) => {
    const order: Record<string, number> = { critical: 0, warning: 1, ok: 2 };
    return (order[a.severity] ?? 3) - (order[b.severity] ?? 3);
  });
  const topRecs = sortedRecs.slice(0, MAX_RECOMMENDATIONS);

  // Group idle buildings by cause.
  const idleGroups = IDLE_CAUSE_ORDER.map((cause) => ({
    cause,
    buildings: idle.filter((b) => b.cause === cause),
  })).filter((g) => g.buildings.length > 0);

  const columns = {
    good: t("columns.good"),
    production: t("columns.production"),
    consumption: t("columns.consumption"),
    net: t("columns.net"),
    stock: t("columns.stock"),
    daysLeft: t("columns.daysLeft"),
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      {/* VersionBanner */}
      {shouldShowVersionBanner(version) && (
        <VersionBanner versionInfo={version} />
      )}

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
          <Factory
            size={22}
            strokeWidth={1.5}
            aria-hidden
            style={{ color: "var(--color-text-muted)" }}
          />
          {t("title")}
        </h1>
      </div>

      {/* Recommendations (top 3 by severity) */}
      {topRecs.length > 0 && (
        <section aria-label={t("recommendationsHeading")}>
          <h2
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "1.125rem",
              fontWeight: 600,
              color: "var(--color-text)",
              marginBottom: "12px",
            }}
          >
            {t("recommendationsHeading")}
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {topRecs.map((rec, i) => (
              <RecommendationCard
                key={i}
                text={t(
                  rec.i18nKey.replace(
                    "dashboard.production.",
                    ""
                  ) as Parameters<typeof t>[0],
                  rec.params as Record<string, string | number>
                )}
                severity={rec.severity}
              />
            ))}
          </div>
        </section>
      )}

      {/* Production table with hide-zero toggle */}
      <section aria-label={t("title")}>
        <ProductionToggleZero label={t("toggleHideZero")}>
          {(hideZero) => {
            const filtered = hideZero
              ? balance.filter((b) => !isZeroActivity(b))
              : balance;

            if (filtered.length === 0) {
              return (
                <p
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "0.875rem",
                    color: "var(--color-text-muted)",
                    padding: "8px 0",
                  }}
                >
                  {tEmpty("noBuildingsBody")}
                </p>
              );
            }

            return <ProductionTable balances={filtered} columns={columns} />;
          }}
        </ProductionToggleZero>
      </section>

      {/* Idle building groups */}
      {idleGroups.length > 0 && (
        <section aria-label={t("idleHeading")}>
          <h2
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "1.125rem",
              fontWeight: 600,
              color: "var(--color-text)",
              marginBottom: "12px",
            }}
          >
            {t("idleHeading")}
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: "12px",
            }}
          >
            {idleGroups.map(({ cause, buildings }) => {
              const count = buildings.length;
              const maxVisible = 10;
              const overflow = count - maxVisible;
              return (
                <IdleBuildingGroup
                  key={cause}
                  cause={cause}
                  causeLabel={t(`idleCauses.${cause as "paused" | "no-worker" | "no-input" | "no-power" | "no-recipe"}`)}
                  buildings={buildings}
                  countLabel={t("idleCount", { count })}
                  moreLabel={
                    overflow > 0
                      ? t("idleMore", { count: overflow })
                      : undefined
                  }
                />
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
