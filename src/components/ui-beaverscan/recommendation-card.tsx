// RecommendationCard — server component.
// Displays a single Recommendation. Calls useTranslations() to resolve the i18nKey.
// Cannot be server-only because useTranslations needs a runtime context.
// However: next-intl's useTranslations works inside server components when
// the locale is set via setRequestLocale(). We keep this as a server component
// and use getTranslations() instead of useTranslations().
//
// Decision: because this component is used both in a server shell and in a client
// tree, we accept the props as already-resolved strings to keep it purely server-
// friendly without duplicating resolve logic.
//
// Caller responsibility: resolve `t(rec.i18nKey, rec.params)` before passing.

import type { Severity } from "@/lib/timberborn/analysis/production/types";
import { SeverityChip } from "./severity-chip";
import { severityColor } from "./_utils";

type RecommendationCardProps = {
  /** Translated recommendation text — caller resolves via t(rec.i18nKey, rec.params). */
  text: string;
  severity: Severity;
};

/**
 * Card with a 4px left border colored by severity, an icon chip, and the recommendation text.
 * Design spec: border-left 4px color severidad + SeverityChip.
 */
export function RecommendationCard({
  text,
  severity,
}: RecommendationCardProps): React.JSX.Element {
  const borderColor = severityColor(severity);

  return (
    <div
      role="note"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        padding: "14px 16px",
        borderRadius: "var(--radius-card)",
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        borderLeft: `4px solid ${borderColor}`,
        boxShadow: "var(--shadow-elev)",
      }}
    >
      <SeverityChip severity={severity}>{text}</SeverityChip>
    </div>
  );
}
