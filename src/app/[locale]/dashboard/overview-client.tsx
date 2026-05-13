"use client";

/**
 * DashboardOverview — client component for the /dashboard overview page.
 *
 * Reads the Zustand world store. Renders either:
 *   - EmptyState (no save loaded / status !== 'ready')
 *   - Full overview (MetricCards + BalanceRows + MapCanvas)
 *
 * Intentionally separated from the page.tsx server shell so that
 * setRequestLocale() remains in a server component while store access
 * stays in this client component.
 */

import { useTranslations } from "next-intl";
import { Users, CalendarDays, Building2, Wheat, FolderOpen } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { useWorldStatus, useWorldResult, useWorldActions } from "@/hooks/use-world";
import { MetricCard } from "@/components/ui-beaverscan/metric-card";
import { BalanceRow } from "@/components/ui-beaverscan/balance-row";
import { EmptyState } from "@/components/ui-beaverscan/empty-state";
import { VersionBanner } from "@/components/ui-beaverscan/version-banner";
import { MapCanvas } from "@/components/ui-beaverscan/map-canvas";
import { Button } from "@/components/ui/button";
import {
  getPopulation,
  getColonyDay,
  countFinishedBuildings,
} from "@/lib/timberborn/world/summary";
import { shouldShowVersionBanner } from "@/lib/timberborn/parser/version";
import type { Locale } from "@/i18n/routing";

type DashboardOverviewProps = {
  locale: Locale;
};

export function DashboardOverview({
  locale,
}: DashboardOverviewProps): React.JSX.Element {
  const t = useTranslations("dashboard.overview");
  const tEmpty = useTranslations("emptyState");

  const status = useWorldStatus();
  const result = useWorldResult();
  const { reset } = useWorldActions();
  const router = useRouter();

  // ── Empty / not-ready state ────────────────────────────────────────────────
  if (status !== "ready" || result === null) {
    return (
      <EmptyState
        icon={FolderOpen}
        title={tEmpty("noSaveTitle")}
        body={tEmpty("noSaveBody")}
        cta={{ label: tEmpty("noSaveCta"), href: "/" }}
      />
    );
  }

  // ── Ready state ────────────────────────────────────────────────────────────
  const { world, version } = result;

  // Settlement name — tolerant narrowing (may not exist in all saves)
  const singletons = world.Singletons as Record<string, unknown>;
  const settlementService = singletons["SettlementNameService"];
  let settlementName = "Untitled colony";
  if (
    typeof settlementService === "object" &&
    settlementService !== null &&
    !Array.isArray(settlementService)
  ) {
    const svc = settlementService as Record<string, unknown>;
    if (typeof svc["SettlementName"] === "string" && svc["SettlementName"] !== "") {
      settlementName = svc["SettlementName"];
    }
  }

  // Derived metrics
  const population = getPopulation(world);
  const colonyDay = getColonyDay(world);
  const buildingCount = countFinishedBuildings(world);

  // Population sublabel — only shown when population data is available
  let populationSublabel: string | undefined;
  if (population !== null) {
    const parts: string[] = [];
    if (population.adults > 0) parts.push(`${population.adults} adults`);
    if (population.children > 0) parts.push(`${population.children} kids`);
    if (population.bots > 0) parts.push(`${population.bots} bots`);
    if (parts.length > 0) {
      populationSublabel = parts.join(" · ");
    }
  }

  function handleLoadAnother(): void {
    reset();
    router.push("/");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      {/* VersionBanner — sticky top, only when needed */}
      {shouldShowVersionBanner(version) && (
        <VersionBanner versionInfo={version} />
      )}

      {/* Top bar: settlement name + load another */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1.5rem",
            fontWeight: 600,
            color: "var(--color-text)",
            letterSpacing: "-0.01em",
          }}
        >
          {settlementName}
        </h1>

        <Button variant="outline" size="sm" onClick={handleLoadAnother}>
          {t("loadAnother")}
        </Button>
      </div>

      {/* MetricCard grid — 3 desktop / 2 tablet / 1 mobile */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
          gap: "16px",
        }}
      >
        <MetricCard
          label={t("metricPopulation")}
          value={population?.total ?? null}
          sublabel={populationSublabel}
          icon={Users}
          locale={locale}
        />
        <MetricCard
          label={t("metricDays")}
          value={colonyDay}
          icon={CalendarDays}
          locale={locale}
        />
        <MetricCard
          label={t("metricBuildings")}
          value={buildingCount}
          icon={Building2}
          locale={locale}
        />
      </div>

      {/* Production balance section */}
      <section>
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1.125rem",
            fontWeight: 600,
            color: "var(--color-text)",
            marginBottom: "12px",
          }}
        >
          {t("balanceTitle")}
        </h2>

        {/* Column headers — desktop only */}
        <div
          className="hidden sm:grid"
          style={{
            gridTemplateColumns: "8fr 1fr 1fr 1fr 1fr",
            padding: "4px 12px",
            marginBottom: "4px",
          }}
        >
          {["Good", "Prod.", "Cons.", "Net", "Days"].map((h) => (
            <div
              key={h}
              style={{
                fontSize: "0.6875rem",
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "var(--color-text-muted)",
                textAlign: h === "Good" ? "left" : "right",
              }}
            >
              {h}
            </div>
          ))}
        </div>

        {/* Placeholder rows — real data from analysis-engineer in weeks 5-6 */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
          }}
        >
          <BalanceRow
            good={{ id: "wheat", displayName: "Wheat", icon: Wheat }}
            production={0}
            consumption={0}
            net={0}
            daysUntilDepletion={null}
          />
          <BalanceRow
            good={{ id: "water", displayName: "Water" }}
            production={0}
            consumption={0}
            net={0}
            daysUntilDepletion={null}
          />
          <BalanceRow
            good={{ id: "logs", displayName: "Logs" }}
            production={0}
            consumption={0}
            net={0}
            daysUntilDepletion={null}
          />
          <BalanceRow
            good={{ id: "planks", displayName: "Planks" }}
            production={0}
            consumption={0}
            net={0}
            daysUntilDepletion={null}
          />
        </div>
      </section>

      {/* Map overview section */}
      <section>
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1.125rem",
            fontWeight: 600,
            color: "var(--color-text)",
            marginBottom: "16px",
          }}
        >
          {t("mapTitle")}
        </h2>

        <div
          style={{
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-card)",
            padding: "20px",
            overflow: "hidden",
          }}
        >
          <MapCanvas world={world} layer="buildings" />
        </div>
      </section>
    </div>
  );
}
