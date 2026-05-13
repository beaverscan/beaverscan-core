"use client";

/**
 * VersionBanner — sticky top banner for non-supported save versions.
 *
 * Decision: client component.
 * Rationale: the optional dismiss button requires useState. If dismiss were
 * removed in the future this component could trivially become a server component.
 *
 * Dismiss behaviour: hides the banner for the current browser session only.
 * Not persisted to localStorage intentionally — on the next page load the
 * banner should reappear so the user is not silently left without the warning.
 */

import { useState } from "react";
import { Clock, Sparkles, HelpCircle, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { shouldShowVersionBanner, type VersionInfo } from "@/lib/timberborn/parser/version";

type VersionBannerProps = {
  versionInfo: VersionInfo;
};

type BannerStyle = {
  background: string;
  borderBottomColor: string;
  Icon: LucideIcon;
};

const BANNER_STYLES: Record<"outdated" | "experimental" | "unknown", BannerStyle> = {
  outdated: {
    background: "color-mix(in srgb, var(--color-warning) 15%, transparent)",
    borderBottomColor: "var(--color-warning)",
    Icon: Clock,
  },
  experimental: {
    background: "color-mix(in srgb, var(--color-warning) 15%, transparent)",
    borderBottomColor: "var(--color-warning)",
    Icon: Sparkles,
  },
  unknown: {
    background: "color-mix(in srgb, var(--color-text-muted) 10%, transparent)",
    borderBottomColor: "var(--color-text-muted)",
    Icon: HelpCircle,
  },
};

export function VersionBanner({ versionInfo }: VersionBannerProps): React.JSX.Element | null {
  const t = useTranslations("versionBanner");
  const [dismissed, setDismissed] = useState(false);

  if (!shouldShowVersionBanner(versionInfo) || dismissed) {
    return null;
  }

  // "supported" is excluded by shouldShowVersionBanner, so the status here is
  // always one of the three banner-triggering values.
  const status = versionInfo.status as "outdated" | "experimental" | "unknown";
  const { background, borderBottomColor, Icon } = BANNER_STYLES[status];

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        background,
        borderBottom: `1px solid ${borderBottomColor}`,
      }}
    >
      <div
        style={{
          maxWidth: "1280px",
          margin: "0 auto",
          padding: "10px 16px",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          flexWrap: "wrap",
        }}
      >
        {/* Status icon */}
        <Icon
          size={16}
          strokeWidth={2}
          aria-hidden
          style={{ color: borderBottomColor, flexShrink: 0 }}
        />

        {/* Message */}
        <span
          style={{
            flex: 1,
            fontSize: "0.8125rem",
            lineHeight: "1.5",
            color: "var(--color-text)",
          }}
        >
          {t(status)}
        </span>

        {/* CTA link to GitHub issues */}
        <a
          href="https://github.com/dinacode/beaverscan-core/issues"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            fontSize: "0.8125rem",
            fontWeight: 500,
            color: "var(--color-primary)",
            textDecoration: "underline",
            textUnderlineOffset: "2px",
            flexShrink: 0,
          }}
        >
          {t("ctaIssue")}
        </a>

        {/* Dismiss button */}
        <button
          type="button"
          aria-label="Dismiss version warning"
          onClick={() => setDismissed(true)}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "24px",
            height: "24px",
            borderRadius: "var(--radius-chip)",
            border: "none",
            background: "transparent",
            cursor: "pointer",
            color: "var(--color-text-muted)",
            flexShrink: 0,
          }}
          className="focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:outline-none hover:bg-[color-mix(in_srgb,var(--color-text-muted)_15%,transparent)]"
        >
          <X size={14} aria-hidden />
        </button>
      </div>
    </div>
  );
}
