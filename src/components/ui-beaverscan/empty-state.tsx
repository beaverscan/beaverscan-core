import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * EmptyState — server component.
 *
 * Props accept pre-resolved strings (the caller does t("key") before passing).
 * This keeps the component reusable across any page without coupling it to a
 * specific i18n namespace.
 *
 * Background texture: public/textures/oak-grain.svg exists (verified at week 0).
 * It is applied at 3% opacity as a subtle visual texture — decorative only,
 * so it does not need an aria-label and is excluded from the accessible tree.
 */

type EmptyStateCta = {
  label: string;
  href: string;
};

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  body: string;
  cta?: EmptyStateCta;
};

export function EmptyState({
  icon: Icon,
  title,
  body,
  cta,
}: EmptyStateProps): React.JSX.Element {
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "clamp(24px, 5vw, 48px)",
        borderRadius: "var(--radius-card)",
        border: "1px dashed var(--color-border)",
        background: "var(--color-surface)",
        overflow: "hidden",
      }}
    >
      {/* Oak-grain texture overlay — decorative, aria-hidden */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "url(/textures/oak-grain.svg)",
          backgroundRepeat: "repeat",
          backgroundSize: "200px 200px",
          opacity: 0.03,
          pointerEvents: "none",
        }}
      />

      {/* Icon */}
      <div
        style={{
          width: "56px",
          height: "56px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: "20px",
          flexShrink: 0,
        }}
        aria-hidden
      >
        <Icon
          size={56}
          strokeWidth={1.5}
          style={{ color: "var(--color-text-muted)" }}
        />
      </div>

      {/* Title */}
      <h3
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "1.5rem",
          lineHeight: "2rem",
          fontWeight: 600,
          color: "var(--color-text)",
          marginBottom: "8px",
          position: "relative",
        }}
      >
        {title}
      </h3>

      {/* Body */}
      <p
        style={{
          fontFamily: "var(--font-sans)",
          fontSize: "0.9375rem",
          lineHeight: "1.5rem",
          color: "var(--color-text-muted)",
          maxWidth: "360px",
          marginBottom: cta ? "24px" : "0",
          position: "relative",
        }}
      >
        {body}
      </p>

      {/* CTA */}
      {cta && (
        <Button variant="primary" size="default" asChild style={{ position: "relative" }}>
          <Link href={cta.href}>{cta.label}</Link>
        </Button>
      )}
    </div>
  );
}
