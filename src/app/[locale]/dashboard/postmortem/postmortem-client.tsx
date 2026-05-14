"use client";

/**
 * PostmortemClient — client component for /dashboard/postmortem.
 *
 * Reads the Zustand world store, runs the full postmortem analysis pipeline
 * in a useMemo, and renders either:
 *   - EmptyState (no save loaded)
 *   - Alive state (colony not dead — "no news is good news" message)
 *   - Solemn postmortem mode (population=0)
 *
 * Hook ordering: all hooks called unconditionally per React rules.
 *
 * Pipeline (per spec):
 *   const balance = computeProductionBalance(world, catalog)
 *   const power = computePowerSummary(world)
 *   const postmortem = buildPostmortem(world, balance, power)
 */

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { FolderOpen, Skull, Heart } from "lucide-react";
import { useWorldResult, useWorldStatus } from "@/hooks/use-world";
import { EmptyState } from "@/components/ui-beaverscan/empty-state";
import { DeathTimeline } from "@/components/ui-beaverscan/death-timeline";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  computeProductionBalance,
  createCatalogPort,
} from "@/lib/timberborn/analysis/production";
import { computePowerSummary } from "@/lib/timberborn/analysis/power";
import { buildPostmortem } from "@/lib/timberborn/analysis/postmortem";
import type { WorldFile } from "@/lib/timberborn/types";
import type {
  Postmortem,
  DeathHypothesis,
  PostmortemRecommendation,
} from "@/lib/timberborn/analysis/postmortem";

// ---------------------------------------------------------------------------
// Analysis pipeline
// ---------------------------------------------------------------------------

function runPostmortemAnalysis(world: WorldFile | null): Postmortem | null {
  if (world === null) return null;
  const catalog = createCatalogPort();
  const balance = computeProductionBalance(world, catalog);
  const power = computePowerSummary(world);
  return buildPostmortem(world, balance, power);
}

// ---------------------------------------------------------------------------
// Hypothesis bar component (horizontal score visualisation)
// ---------------------------------------------------------------------------

type HypothesisBarProps = {
  hypothesis: DeathHypothesis;
  label: string;
  isPrimary: boolean;
};

function HypothesisBar({
  hypothesis,
  label,
  isPrimary,
}: HypothesisBarProps): React.JSX.Element {
  const barColor =
    hypothesis.score >= 70
      ? "var(--color-danger)"
      : hypothesis.score >= 40
      ? "var(--color-warning)"
      : "var(--color-text-muted)";

  if (isPrimary) {
    return (
      <div
        style={{
          padding: "20px 24px",
          borderRadius: "var(--radius-card)",
          background: "color-mix(in srgb, var(--color-danger) 6%, var(--color-surface))",
          border: "1px solid var(--color-danger)",
          marginBottom: "16px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "10px",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "1.125rem",
              fontWeight: 600,
              color: "var(--color-text)",
            }}
          >
            {label}
          </span>
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "1rem",
              fontWeight: 700,
              color: barColor,
            }}
          >
            {hypothesis.score}/100
          </span>
        </div>

        {/* Score bar */}
        <div
          role="meter"
          aria-valuenow={hypothesis.score}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Confidence score: ${hypothesis.score} out of 100`}
          style={{
            height: "8px",
            borderRadius: "999px",
            background: "var(--color-border)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${hypothesis.score}%`,
              background: barColor,
              borderRadius: "999px",
              transition: "width 600ms ease-out",
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "12px",
        padding: "10px 0",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <span
        style={{
          flex: "1 1 auto",
          fontFamily: "var(--font-sans)",
          fontSize: "0.875rem",
          color: "var(--color-text-muted)",
        }}
      >
        {label}
      </span>
      <div
        style={{
          width: "80px",
          height: "4px",
          borderRadius: "999px",
          background: "var(--color-border)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${hypothesis.score}%`,
            background: barColor,
            borderRadius: "999px",
          }}
        />
      </div>
      <span
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: "0.75rem",
          color: "var(--color-text-muted)",
          minWidth: "40px",
          textAlign: "right",
        }}
      >
        {hypothesis.score}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Recommendation card
// ---------------------------------------------------------------------------

type PostmortemRecCardProps = {
  text: string;
};

function PostmortemRecCard({ text }: PostmortemRecCardProps): React.JSX.Element {
  return (
    <div
      style={{
        padding: "14px 16px",
        borderRadius: "var(--radius-chip, 6px)",
        border: "1px solid var(--color-border)",
        background: "var(--color-surface)",
        fontFamily: "var(--font-sans)",
        fontSize: "0.875rem",
        color: "var(--color-text)",
        lineHeight: "1.5",
      }}
    >
      {text}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function PostmortemClient(): React.JSX.Element {
  const t = useTranslations("dashboard.postmortem");

  const status = useWorldStatus();
  const result = useWorldResult();

  const world = result?.world ?? null;
  const postmortem = useMemo(() => runPostmortemAnalysis(world), [world]);

  // ── Empty / not-ready state ──────────────────────────────────────────────
  if (status !== "ready" || result === null || postmortem === null) {
    return (
      <EmptyState
        icon={FolderOpen}
        title={t("alive.title")}
        body={t("alive.body")}
        cta={{ label: t("alive.cta"), href: "/" }}
      />
    );
  }

  // ── Alive state ──────────────────────────────────────────────────────────
  if (!postmortem.isDead) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          padding: "clamp(24px, 5vw, 64px)",
          gap: "16px",
        }}
      >
        <Heart
          size={56}
          strokeWidth={1.5}
          aria-hidden
          style={{ color: "var(--color-accent)" }}
        />
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1.5rem",
            fontWeight: 600,
            color: "var(--color-text)",
          }}
        >
          {t("alive.title")}
        </h1>
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.9375rem",
            color: "var(--color-text-muted)",
            maxWidth: "400px",
          }}
        >
          {t("alive.body")}
        </p>
        <Button variant="outline" size="sm" asChild>
          <Link href="/dashboard">{t("alive.cta")}</Link>
        </Button>
      </div>
    );
  }

  // ── Dead state — solemn postmortem ───────────────────────────────────────
  const { timeline, hypotheses, recommendations, finalDay, finalPopulation } =
    postmortem;

  // Filter hypotheses with score > 0 for display (include all, but show top ones prominently)
  const sortedHyps = [...hypotheses].sort((a, b) => b.score - a.score);
  const primaryHyp = sortedHyps[0];
  const secondaryHyps = sortedHyps.slice(1).filter((h) => h.score > 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "40px" }}>
      {/* Solemn header */}
      <div
        style={{
          textAlign: "center",
          padding: "32px 24px",
          borderRadius: "var(--radius-card)",
          background: "color-mix(in srgb, var(--color-danger) 6%, var(--color-surface))",
          border: "1px solid var(--color-border)",
        }}
      >
        <Skull
          size={48}
          strokeWidth={1}
          aria-hidden
          style={{ color: "var(--color-danger)", marginBottom: "16px" }}
        />
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "clamp(1.5rem, 3vw, 2rem)",
            fontWeight: 700,
            color: "var(--color-text)",
            letterSpacing: "-0.01em",
            marginBottom: "8px",
          }}
        >
          {t("dead.title")}
        </h1>
        <p
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "0.9375rem",
            color: "var(--color-text-muted)",
          }}
        >
          {t("dead.subtitle", {
            finalDay: finalDay ?? "?",
            finalPopulation,
          })}
        </p>
      </div>

      {/* Timeline */}
      {timeline.length > 0 && (
        <section aria-label={t("timeline.heading")}>
          <h2
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "1.125rem",
              fontWeight: 600,
              color: "var(--color-text)",
              marginBottom: "20px",
            }}
          >
            {t("timeline.heading")}
          </h2>
          <DeathTimeline events={timeline} />
        </section>
      )}

      {/* Cause of death */}
      {primaryHyp !== undefined && (
        <section aria-label={t("hypothesesHeading")}>
          <h2
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "1.125rem",
              fontWeight: 600,
              color: "var(--color-text)",
              marginBottom: "16px",
            }}
          >
            {t("hypothesesHeading")}
          </h2>

          {/* Primary hypothesis — large card with score bar */}
          <HypothesisBar
            hypothesis={primaryHyp}
            // i18nKey is "hypotheses.X" — sub-key resolved within the namespace
            label={t(primaryHyp.i18nKey as Parameters<typeof t>[0], primaryHyp.params as Record<string, string | number>)}
            isPrimary
          />

          {/* Secondary hypotheses — compact list */}
          {secondaryHyps.length > 0 && (
            <div>
              {secondaryHyps.map((hyp) => (
                <HypothesisBar
                  key={hyp.kind}
                  hypothesis={hyp}
                  label={t(hyp.i18nKey as Parameters<typeof t>[0], hyp.params as Record<string, string | number>)}
                  isPrimary={false}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Recommendations */}
      {recommendations.length > 0 && (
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
            {recommendations.map((rec: PostmortemRecommendation, idx: number) => (
              <PostmortemRecCard
                key={idx}
                text={t(
                  rec.i18nKey as Parameters<typeof t>[0],
                  rec.params as Record<string, string | number>
                )}
              />
            ))}
          </div>
        </section>
      )}

      {/* Share CTA — disabled in MVP */}
      <div style={{ display: "flex", justifyContent: "center", paddingTop: "8px" }}>
        <Button
          variant="primary"
          size="default"
          disabled
          aria-disabled="true"
          title={t("shareDisabledTooltip")}
        >
          {t("shareDisabled")}
        </Button>
      </div>
    </div>
  );
}
