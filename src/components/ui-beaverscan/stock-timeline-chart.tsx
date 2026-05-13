"use client";

// StockTimelineChart — client component.
// Recharts LineChart for 30-day stock projection.
// Water = --color-secondary, Food = --color-accent.
// Respects prefers-reduced-motion by disabling animations.

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import type { StockTimelinePoint } from "@/lib/timberborn/analysis/drought/types";

type StockTimelineChartProps = {
  data: StockTimelinePoint[];
  /** Pre-resolved axis and legend labels. Caller resolves via t(). */
  labels: {
    axisDay: string;
    axisStock: string;
    water: string;
    food: string;
    title: string;
  };
};

/**
 * 30-day stock projection chart using Recharts LineChart.
 * Accessible: aria-label on container, tooltip with font-mono values.
 * Reduced-motion: isAnimationActive=false disables entry animations.
 */
export function StockTimelineChart({
  data,
  labels,
}: StockTimelineChartProps): React.JSX.Element {
  // Detect reduced-motion preference for disabling animations.
  // SSR-safe: defaults to false on server, re-evaluates in browser.
  const prefersReducedMotion =
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

  const animationActive = !prefersReducedMotion;

  return (
    <div
      role="img"
      aria-label={labels.title}
      style={{
        width: "100%",
        padding: "16px",
        borderRadius: "var(--radius-card)",
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        boxShadow: "var(--shadow-elev)",
      }}
    >
      <p
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "1rem",
          fontWeight: 600,
          color: "var(--color-text)",
          marginBottom: "16px",
        }}
      >
        {labels.title}
      </p>

      <ResponsiveContainer width="100%" height={240}>
        <LineChart
          data={data}
          margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />

          <XAxis
            dataKey="day"
            label={{
              value: labels.axisDay,
              position: "insideBottom",
              offset: -2,
              style: {
                fontFamily: "var(--font-sans)",
                fontSize: 11,
                fill: "var(--color-text-muted)",
              },
            }}
            tick={{
              fontFamily: "var(--font-mono)",
              fontSize: 11,
              fill: "var(--color-text-muted)",
            }}
            axisLine={{ stroke: "var(--color-border)" }}
            tickLine={false}
          />

          <YAxis
            label={{
              value: labels.axisStock,
              angle: -90,
              position: "insideLeft",
              style: {
                fontFamily: "var(--font-sans)",
                fontSize: 11,
                fill: "var(--color-text-muted)",
              },
            }}
            tick={{
              fontFamily: "var(--font-mono)",
              fontSize: 11,
              fill: "var(--color-text-muted)",
            }}
            axisLine={{ stroke: "var(--color-border)" }}
            tickLine={false}
            width={56}
          />

          <Tooltip
            contentStyle={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.8125rem",
              background: "var(--color-surface-elevated)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-chip)",
            }}
            labelStyle={{ color: "var(--color-text-muted)" }}
            itemStyle={{ color: "var(--color-text)" }}
          />

          <Legend
            wrapperStyle={{
              fontFamily: "var(--font-sans)",
              fontSize: "0.8125rem",
              color: "var(--color-text-muted)",
              paddingTop: "8px",
            }}
          />

          <Line
            type="monotone"
            dataKey="water"
            name={labels.water}
            stroke="var(--color-secondary)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
            isAnimationActive={animationActive}
          />

          <Line
            type="monotone"
            dataKey="food"
            name={labels.food}
            stroke="var(--color-accent)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
            isAnimationActive={animationActive}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
