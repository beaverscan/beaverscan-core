"use client";

/**
 * /[locale]/analyze/error — parse error screen.
 *
 * Client component: reads Zustand world store.
 *
 * Three mapped error variants (from error.kind):
 *   corrupt-zip               → corruptTitle / corruptBody
 *   missing-world-json
 *   empty-world-json          → missingTitle / missingBody
 *   invalid-json
 *   not-world-file            → invalidTitle / invalidBody
 *
 * Fallback (error === null, direct URL access):
 *   Shows the generic analyzeError.title / analyzeError.subtitle.
 *
 * CTA: reset() store + router.push("/").
 */

import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { useWorldError, useWorldFileName, useWorldActions } from "@/hooks/use-world";
import { BeaverGlyph } from "@/components/ui-beaverscan/beaver-glyph";
import { ThemeToggle } from "@/components/ui-beaverscan/theme-toggle";
import { Button } from "@/components/ui/button";
import type { TimberError } from "@/lib/timberborn/parser";

// ---------------------------------------------------------------------------
// Error-kind → i18n key mapping
// ---------------------------------------------------------------------------

type ErrorTitleKey =
  | "corruptTitle"
  | "missingTitle"
  | "invalidTitle"
  | "title";

type ErrorBodyKey =
  | "corruptBody"
  | "missingBody"
  | "invalidBody"
  | "subtitle";

function resolveKeys(error: TimberError | null): {
  titleKey: ErrorTitleKey;
  bodyKey: ErrorBodyKey;
} {
  if (error === null) {
    return { titleKey: "title", bodyKey: "subtitle" };
  }

  switch (error.kind) {
    case "corrupt-zip":
      return { titleKey: "corruptTitle", bodyKey: "corruptBody" };

    case "missing-world-json":
    case "empty-world-json":
      return { titleKey: "missingTitle", bodyKey: "missingBody" };

    case "invalid-json":
    case "not-world-file":
      return { titleKey: "invalidTitle", bodyKey: "invalidBody" };

    default: {
      // Exhaustiveness guard: if a new error kind is added to TimberError
      // the compiler will catch it here. At runtime we fall back to generic.
      const _exhaustive: never = error;
      void _exhaustive;
      return { titleKey: "title", bodyKey: "subtitle" };
    }
  }
}

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------

export default function AnalyzeErrorPage(): React.JSX.Element {
  const t = useTranslations("analyzeError");
  const error = useWorldError();
  const fileName = useWorldFileName();
  const { reset } = useWorldActions();
  const router = useRouter();

  const { titleKey, bodyKey } = resolveKeys(error);

  function handleCta(): void {
    reset();
    router.push("/");
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        background: "var(--color-bg)",
      }}
    >
      {/* Minimal header */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 24px",
          borderBottom: "1px solid var(--color-border)",
          background: "var(--color-bg)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <BeaverGlyph
            size={20}
            className="text-[var(--color-primary)]"
            title="Beaverscan"
          />
          <span
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 600,
              fontSize: "1rem",
              color: "var(--color-text)",
              letterSpacing: "-0.01em",
            }}
          >
            Beaverscan
          </span>
        </div>
        <ThemeToggle />
      </header>

      {/* Centered error content */}
      <main
        id="main-content"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "48px 24px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "16px",
            maxWidth: "480px",
            width: "100%",
          }}
        >
          {/* Error icon */}
          <AlertTriangle
            size={56}
            strokeWidth={1.5}
            aria-hidden
            style={{ color: "var(--color-danger)" }}
          />

          {/* Title */}
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(1.25rem, 3vw, 1.75rem)",
              fontWeight: 600,
              color: "var(--color-text)",
              lineHeight: 1.25,
            }}
          >
            {t(titleKey)}
          </h1>

          {/* Body */}
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "0.9375rem",
              lineHeight: 1.6,
              color: "var(--color-text-muted)",
            }}
          >
            {t(bodyKey)}
          </p>

          {/* Mono sub-text: file name + error kind */}
          {(fileName !== null || error !== null) && (
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "0.8125rem",
                color: "var(--color-text-muted)",
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-chip)",
                padding: "8px 12px",
                wordBreak: "break-all",
                textAlign: "left",
                width: "100%",
              }}
            >
              {fileName !== null && (
                <div>
                  <span style={{ color: "var(--color-text-muted)", opacity: 0.6 }}>
                    file:{" "}
                  </span>
                  {fileName}
                </div>
              )}
              {error !== null && (
                <div>
                  <span style={{ color: "var(--color-text-muted)", opacity: 0.6 }}>
                    kind:{" "}
                  </span>
                  {error.kind}
                </div>
              )}
            </div>
          )}

          {/* CTA */}
          <Button
            variant="primary"
            size="default"
            onClick={handleCta}
            style={{ marginTop: "8px" }}
          >
            {t("cta")}
          </Button>
        </div>
      </main>
    </div>
  );
}
