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

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Users, CalendarDays, Building2, FolderOpen, AlertTriangle, Skull, Share2 } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { useWorldStatus, useWorldResult, useWorldActions } from "@/hooks/use-world";
import { MetricCard } from "@/components/ui-beaverscan/metric-card";
import { BalanceRow } from "@/components/ui-beaverscan/balance-row";
import { EmptyState } from "@/components/ui-beaverscan/empty-state";
import { VersionBanner } from "@/components/ui-beaverscan/version-banner";
import { MapCanvas } from "@/components/ui-beaverscan/map-canvas";
import { Button } from "@/components/ui/button";
import { ShareDialog } from "@/components/share/ShareDialog";
import {
  getPopulation,
  getColonyDay,
  countFinishedBuildings,
} from "@/lib/timberborn/world/summary";
import { shouldShowVersionBanner } from "@/lib/timberborn/parser/version";
import {
  computeProductionBalance,
  createCatalogPort,
} from "@/lib/timberborn/analysis/production";
import { computePowerSummary } from "@/lib/timberborn/analysis/power";
import { detectCrisis, buildPostmortem } from "@/lib/timberborn/analysis/postmortem";
import { buildDroughtSummary } from "@/lib/timberborn/analysis/drought/summary";
import type { Locale } from "@/i18n/routing";
import type { CrisisSignal } from "@/lib/timberborn/analysis/postmortem";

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

  // TOP 4 production balance rows sorted by consumptionPerDay desc.
  // Computed once per world change. Must be called unconditionally (hooks rule).
  // Returns empty array when world is null.
  // Note: the domain now filters out cycleHours=null recipes at source (A-NEW-6),
  // so no post-filter is needed here. All entries in balance have meaningful data.
  const world = result?.world ?? null;

  const [shareOpen, setShareOpen] = useState(false);

  const analysisData = useMemo(() => {
    if (world === null) return null;
    const catalog = createCatalogPort();
    const balance = computeProductionBalance(world, catalog);
    const power = computePowerSummary(world);
    const drought = buildDroughtSummary(world);
    const crisis = detectCrisis(world, balance);
    const postmortem = buildPostmortem(world, balance, power);
    return { balance, power, drought, crisis, postmortem };
  }, [world]);

  const top4Balance = analysisData?.balance.slice(0, 4) ?? [];
  const crisis: CrisisSignal | null = analysisData?.crisis ?? null;
  const isDead: boolean = analysisData?.postmortem.isDead ?? false;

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
  // result is non-null here (guarded above). world is safe to access.
  const { world: safeWorld, version } = result;

  // Settlement name — tolerant narrowing (may not exist in all saves)
  const singletons = safeWorld.Singletons as Record<string, unknown>;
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
  const population = getPopulation(safeWorld);
  const colonyDay = getColonyDay(safeWorld);
  const buildingCount = countFinishedBuildings(safeWorld);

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

  // Production entry passed to ShareDialog: first good by consumption desc (same sort as balance).
  // MVP: SharePayloadV1 stores a single ProductionBalance record. The dialog's production prop
  // mirrors that type. When no goods are tracked, we supply a zero-value sentinel.
  const shareProduction = analysisData?.balance[0] ?? {
    goodId: "",
    productionPerDay: 0,
    consumptionPerDay: 0,
    netPerDay: 0,
    currentStock: 0,
    daysUntilEmpty: null,
    contributingBuildings: [],
    severity: "ok" as const,
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      {/* VersionBanner — sticky top, only when needed */}
      {shouldShowVersionBanner(version) && (
        <VersionBanner versionInfo={version} />
      )}

      {/* Dead banner — colony is fully dead, link to postmortem */}
      {isDead && (
        <div
          role="alert"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            padding: "12px 16px",
            borderRadius: "var(--radius-card)",
            background: "color-mix(in srgb, var(--color-danger) 10%, var(--color-surface))",
            border: "1px solid var(--color-danger)",
          }}
        >
          <Skull
            size={18}
            strokeWidth={1.5}
            aria-hidden
            style={{ color: "var(--color-danger)", flexShrink: 0 }}
          />
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "0.875rem",
              color: "var(--color-text)",
              flex: "1 1 auto",
            }}
          >
            {t("deadBanner.title")}
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/postmortem">{t("deadBanner.cta")}</Link>
          </Button>
        </div>
      )}

      {/* Crisis banner — colony alive but in critical trouble */}
      {!isDead && crisis !== null && crisis.hasCrisis && (
        <div
          role="alert"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            padding: "12px 16px",
            borderRadius: "var(--radius-card)",
            background: "color-mix(in srgb, var(--color-warning) 10%, var(--color-surface))",
            border: "1px solid var(--color-warning)",
          }}
        >
          <AlertTriangle
            size={18}
            strokeWidth={1.5}
            aria-hidden
            style={{ color: "var(--color-warning)", flexShrink: 0 }}
          />
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "0.875rem",
              color: "var(--color-text)",
              flex: "1 1 auto",
            }}
          >
            {t("crisisBanner.body", {
              criticalCount: crisis.criticalGoods.length,
              daysToCollapse: crisis.estimatedDaysToCollapse ?? "?",
            })}
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/postmortem">{t("crisisBanner.cta")}</Link>
          </Button>
        </div>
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

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShareOpen(true)}
            aria-label={t("shareButton")}
          >
            <Share2 size={14} strokeWidth={1.5} aria-hidden />
            {t("shareButton")}
          </Button>
          <Button variant="outline" size="sm" onClick={handleLoadAnother}>
            {t("loadAnother")}
          </Button>
        </div>
      </div>

      {/* ShareDialog — mounted once, opened by the Share button above */}
      {analysisData !== null && (
        <ShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          world={safeWorld}
          production={shareProduction}
          drought={analysisData.drought}
          power={analysisData.power}
          postmortem={analysisData.postmortem.isDead ? analysisData.postmortem : null}
        />
      )}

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

        {/* TOP 4 production balance rows by consumptionPerDay desc */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
          }}
        >
          {top4Balance.length > 0 ? (
            top4Balance.map((b) => (
              <BalanceRow
                key={b.goodId}
                good={{ id: b.goodId, displayName: b.goodId }}
                production={b.productionPerDay}
                consumption={b.consumptionPerDay}
                net={b.netPerDay}
                daysUntilDepletion={b.daysUntilEmpty}
              />
            ))
          ) : (
            <p
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "0.875rem",
                color: "var(--color-text-muted)",
                padding: "8px 12px",
              }}
            >
              {t("noProductionData")}
            </p>
          )}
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
          <MapCanvas world={safeWorld} layer="buildings" />
        </div>
      </section>
    </div>
  );
}
