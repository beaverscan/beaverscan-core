import type { LucideIcon } from "lucide-react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import {
  Card,
  CardHeader,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import type { Locale } from "@/i18n/routing";

/**
 * MetricCard — presentational server component.
 *
 * Displays a single colony metric with optional icon, sublabel, and delta chip.
 *
 * --- Locale handling ---
 * The `locale` prop controls Intl.NumberFormat for large numbers (e.g. "1,234").
 * If not provided it defaults to "en-US". This is intentional: the component is
 * server-renderable without needing to call useLocale() or access request context.
 * Callers that need locale-aware formatting should pass the locale from
 * `getLocale()` (server) or `useLocale()` (client).
 *
 * --- null / undefined value ---
 * When value is null or undefined an em-dash ("—") is rendered in place of the
 * number. This matches the null-returning pattern of world/summary helpers.
 *
 * --- Sparkline ---
 * TODO (week 5-6): add optional sparkline prop once Recharts is integrated.
 * Spec: sparkline?: number[] — renders a 64px wide Recharts LineChart below the
 * main value. Omitted in week 3-4 per PLAN.md.
 *
 * --- Delta sign ---
 * When value === 0 and delta.sign === "positive" the chip shows accent green (0
 * is not a loss). Pass sign: "neutral" explicitly when zero means no change.
 */

export type DeltaSign = "positive" | "negative" | "neutral";

export type MetricCardDelta = {
  value: number;
  sign: DeltaSign;
};

type MetricCardProps = {
  label: string;
  value: number | string | null | undefined;
  sublabel?: string;
  delta?: MetricCardDelta;
  icon?: LucideIcon;
  locale?: Locale | "en-US";
};

const DELTA_ICON: Record<DeltaSign, LucideIcon> = {
  positive: TrendingUp,
  negative: TrendingDown,
  neutral: Minus,
};

const DELTA_COLOR: Record<DeltaSign, string> = {
  positive: "var(--color-accent)",
  negative: "var(--color-danger)",
  neutral: "var(--color-text-muted)",
};

const DELTA_BG: Record<DeltaSign, string> = {
  positive: "color-mix(in srgb, var(--color-accent) 12%, transparent)",
  negative: "color-mix(in srgb, var(--color-danger) 12%, transparent)",
  neutral: "color-mix(in srgb, var(--color-text-muted) 10%, transparent)",
};

function formatValue(
  value: number | string | null | undefined,
  locale: string
): string {
  if (value === null || value === undefined) return "—"; // em-dash
  if (typeof value === "string") return value;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(
    value
  );
}

export function MetricCard({
  label,
  value,
  sublabel,
  delta,
  icon: Icon,
  locale = "en-US",
}: MetricCardProps): React.JSX.Element {
  const formatted = formatValue(value, locale);

  return (
    <Card
      style={{
        gap: 0,
        padding: 0,
      }}
    >
      {/* Header: icon + label */}
      <CardHeader
        style={{
          padding: "16px 20px 8px 20px",
          gap: "6px",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        {Icon && (
          <Icon
            size={16}
            strokeWidth={1.5}
            aria-hidden
            style={{ color: "var(--color-text-muted)", flexShrink: 0 }}
          />
        )}
        <span
          style={{
            fontSize: "0.6875rem",
            fontWeight: 600,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: "var(--color-text-muted)",
          }}
        >
          {label}
        </span>
      </CardHeader>

      {/* Body: main value + sublabel */}
      <CardContent style={{ padding: "0 20px 12px 20px" }}>
        <div
          aria-label={`${label}: ${formatted}`}
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "2.5rem",
            lineHeight: "3rem",
            fontWeight: 500,
            color: "var(--color-text)",
            letterSpacing: "-0.02em",
          }}
        >
          {formatted}
        </div>

        {sublabel && (
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.8125rem",
              lineHeight: "1.5",
              color: "var(--color-text-muted)",
              marginTop: "2px",
            }}
          >
            {sublabel}
          </div>
        )}
      </CardContent>

      {/* Footer: delta chip (optional) */}
      {delta && (
        <CardFooter style={{ padding: "0 20px 16px 20px" }}>
          {(() => {
            const DeltaIcon = DELTA_ICON[delta.sign];
            const color = DELTA_COLOR[delta.sign];
            const bg = DELTA_BG[delta.sign];
            const prefix = delta.sign === "positive" ? "+" : delta.sign === "negative" ? "-" : "";
            const absValue = Math.abs(delta.value);
            const formattedDelta = new Intl.NumberFormat(locale, {
              maximumFractionDigits: 0,
            }).format(absValue);

            return (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "2px 8px",
                  borderRadius: "var(--radius-pill)",
                  background: bg,
                  color,
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.75rem",
                  fontWeight: 500,
                }}
              >
                <DeltaIcon size={12} strokeWidth={2} aria-hidden />
                {prefix}{formattedDelta}
              </span>
            );
          })()}
        </CardFooter>
      )}
    </Card>
  );
}
