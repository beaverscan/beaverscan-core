"use client";

/**
 * DeathTimeline — client component vertical timeline.
 *
 * Renders DeathTimelineEvent[] as a vertical flex timeline.
 * Uses only flexbox and Lucide icons — no D3, no server-only APIs.
 * Client component so it can use useTranslations() from next-intl.
 *
 * Each event shows:
 *   - Icon (Lucide) by kind
 *   - Day number (large, monospace)
 *   - Kind label (i18n)
 *   - Details as key:value pairs (small, muted)
 *   - "estimated" badge when source === 'estimated'
 *
 * Decision Q-C: estimated events get italic font + Badge "estimated".
 */

import {
  Flag,
  Sun,
  AlertTriangle,
  Wheat,
  Droplets,
  Skull,
  Clock,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { DeathTimelineEvent } from "@/lib/timberborn/analysis/postmortem";

// ---------------------------------------------------------------------------
// Icon mapping
// ---------------------------------------------------------------------------

const EVENT_ICONS = {
  colonyStart: Flag,
  droughtStart: Sun,
  badtideStart: AlertTriangle,
  foodDepleted: Wheat,
  waterDepleted: Droplets,
  populationCollapse: Skull,
  currentDay: Clock,
} as const;

// ---------------------------------------------------------------------------
// Colour mapping (connector line colour + icon colour)
// ---------------------------------------------------------------------------

type EventKind = DeathTimelineEvent["kind"];

function eventColor(kind: EventKind): string {
  switch (kind) {
    case "colonyStart":
      return "var(--color-accent)";
    case "droughtStart":
      return "var(--color-warning)";
    case "badtideStart":
      return "var(--color-warning)";
    case "foodDepleted":
      return "var(--color-danger)";
    case "waterDepleted":
      return "var(--color-secondary)";
    case "populationCollapse":
      return "var(--color-danger)";
    case "currentDay":
      return "var(--color-text-muted)";
  }
}

// ---------------------------------------------------------------------------
// Single event item
// ---------------------------------------------------------------------------

type TimelineEventItemProps = {
  event: DeathTimelineEvent;
  kindLabel: string;
  estimatedLabel: string;
  isLast: boolean;
};

function TimelineEventItem({
  event,
  kindLabel,
  estimatedLabel,
  isLast,
}: TimelineEventItemProps): React.JSX.Element {
  const Icon = EVENT_ICONS[event.kind];
  const color = eventColor(event.kind);
  const isEstimated = event.source === "estimated";

  return (
    <div style={{ display: "flex", gap: "16px" }}>
      {/* Left column: icon + connector line */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          flexShrink: 0,
          width: "32px",
        }}
      >
        {/* Icon circle */}
        <div
          aria-hidden
          style={{
            width: "32px",
            height: "32px",
            borderRadius: "50%",
            background: `color-mix(in srgb, ${color} 15%, var(--color-surface))`,
            border: `2px solid ${color}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Icon size={16} strokeWidth={1.5} style={{ color }} />
        </div>

        {/* Connector line (hidden for last item) */}
        {!isLast && (
          <div
            aria-hidden
            style={{
              flex: "1 1 auto",
              width: "2px",
              background: "var(--color-border)",
              minHeight: "24px",
              marginTop: "4px",
            }}
          />
        )}
      </div>

      {/* Right column: content */}
      <div
        style={{
          paddingBottom: isLast ? "0" : "24px",
          flex: "1 1 auto",
          minWidth: 0,
        }}
      >
        {/* Day + estimated badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            marginBottom: "2px",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "1.5rem",
              fontWeight: 700,
              color: "var(--color-text)",
              lineHeight: "1",
            }}
          >
            {Math.round(event.day)}
          </span>
          {isEstimated && (
            <Badge
              variant="secondary"
              style={{
                fontStyle: "italic",
                fontSize: "0.6875rem",
                padding: "1px 6px",
              }}
            >
              {estimatedLabel}
            </Badge>
          )}
        </div>

        {/* Kind label */}
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "0.875rem",
            fontWeight: 600,
            color: "var(--color-text)",
            fontStyle: isEstimated ? "italic" : "normal",
            marginBottom: Object.keys(event.details).length > 0 ? "6px" : "0",
          }}
        >
          {kindLabel}
        </p>

        {/* Details key-value pairs */}
        {Object.keys(event.details).length > 0 && (
          <dl
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "4px 16px",
              margin: 0,
            }}
          >
            {Object.entries(event.details).map(([key, val]) => (
              <div
                key={key}
                style={{ display: "flex", gap: "4px", alignItems: "baseline" }}
              >
                <dt
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.6875rem",
                    color: "var(--color-text-muted)",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  {key}:
                </dt>
                <dd
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.75rem",
                    color: "var(--color-text)",
                    margin: 0,
                  }}
                >
                  {String(val)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Public component — client component using useTranslations
// ---------------------------------------------------------------------------

type DeathTimelineProps = {
  events: DeathTimelineEvent[];
};

/**
 * Client component: renders DeathTimelineEvent[] as a vertical timeline.
 * Uses useTranslations() so it is safe to import from other client components.
 */
export function DeathTimeline({
  events,
}: DeathTimelineProps): React.JSX.Element {
  const t = useTranslations("dashboard.postmortem");

  if (events.length === 0) {
    return <></>;
  }

  return (
    <div
      role="list"
      aria-label={t("timeline.heading")}
      style={{ display: "flex", flexDirection: "column" }}
    >
      {events.map((event, idx) => (
        <div key={`${event.kind}-${event.day}-${idx}`} role="listitem">
          <TimelineEventItem
            event={event}
            kindLabel={t(`timeline.event.${event.kind}`)}
            estimatedLabel={t("timeline.estimatedChip")}
            isLast={idx === events.length - 1}
          />
        </div>
      ))}
    </div>
  );
}
