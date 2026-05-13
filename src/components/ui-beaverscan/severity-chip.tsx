// SeverityChip — server component.
// Badge with Lucide icon + text. Variants: ok | warning | critical.
// Meets WCAG AA: color is never the only differentiator (icon + label also present).

import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import type { Severity } from "@/lib/timberborn/analysis/production/types";
import { severityColor, severityBg } from "./_utils";

type SeverityChipProps = {
  severity: Severity;
  children: React.ReactNode;
};

const ICON = {
  ok: CheckCircle2,
  warning: AlertTriangle,
  critical: XCircle,
} as const;

/**
 * Inline chip that communicates severity via icon + color + text.
 * Relies on the caller to supply translated text as children.
 */
export function SeverityChip({
  severity,
  children,
}: SeverityChipProps): React.JSX.Element {
  const Icon = ICON[severity];
  const color = severityColor(severity);
  const bg = severityBg(severity);

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        padding: "2px 10px",
        borderRadius: "var(--radius-pill)",
        background: bg,
        color,
        fontFamily: "var(--font-sans)",
        fontSize: "0.75rem",
        fontWeight: 500,
        whiteSpace: "nowrap",
      }}
    >
      <Icon size={12} strokeWidth={2} aria-hidden />
      {children}
    </span>
  );
}
