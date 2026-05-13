"use client";

// ParseProgress — shows the 4-step parse pipeline while status === 'parsing'.
//
// When status === 'error' this component renders nothing; the /analyze/error
// page is responsible for that state.
//
// When status === 'ready' the steps are shown with all checkmarks so the user
// can see the completed pipeline before the redirect fires.
//
// Reduced-motion: the spinner is replaced with a static check icon for all
// steps when the user prefers reduced motion. globals.css already shortens all
// animation durations via @media (prefers-reduced-motion: reduce), but the
// spinner itself is driven by an SVG animation that we must also guard.

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WorldStatus } from "@/stores/world-store";
import type { ParseResult } from "@/lib/timberborn/parser";

// The four steps in the parse pipeline, in order.
const STEP_KEYS = [
  "analyze.reading",
  "analyze.decompressing",
  "analyze.parsing",
  "analyze.computing",
] as const;

type StepKey = (typeof STEP_KEYS)[number];

// A step is "done" when all steps before and including it have completed.
// During parsing we show each step as spinning in turn.
// For simplicity in this MVP the UI always shows all four steps as "in progress"
// simultaneously (the parse is synchronous and typically <3s), then all as done
// when ready. An incremental step tracker would require parser instrumentation
// that does not exist yet.

type ParseProgressProps = {
  status: WorldStatus;
  result?: ParseResult | null;
};

function useReducedMotion(): boolean {
  // Lazy initializer reads the media query on the first render (client only).
  // The effect only subscribes to *changes* — never calls setState synchronously
  // inside the effect body, which avoids the react-hooks/set-state-in-effect rule.
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  return reduced;
}

export function ParseProgress({
  status,
  result,
}: ParseProgressProps): React.JSX.Element | null {
  const t = useTranslations();
  const reducedMotion = useReducedMotion();

  // Not our responsibility — /analyze/error handles this.
  if (status === "error") return null;
  // Nothing to show yet.
  if (status === "idle") return null;

  const allDone = status === "ready";

  return (
    <div
      className="flex w-full max-w-sm flex-col gap-4"
      role="status"
      aria-live="polite"
      aria-label="Parsing progress"
    >
      {/* Step list */}
      <ol className="flex flex-col gap-3">
        {STEP_KEYS.map((key: StepKey) => {
          return (
            <li key={key} className="flex items-center gap-3">
              {/* Step icon */}
              <span
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                  allDone
                    ? "bg-[var(--color-accent)]"
                    : "bg-[var(--color-border)]"
                )}
                aria-hidden
              >
                {allDone ? (
                  <Check
                    size={12}
                    strokeWidth={2.5}
                    style={{ color: "#ffffff" }}
                  />
                ) : reducedMotion ? (
                  // Static icon when motion is reduced — a neutral dot.
                  <span
                    style={{
                      display: "block",
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: "var(--color-primary)",
                    }}
                  />
                ) : (
                  <Loader2
                    size={12}
                    strokeWidth={2}
                    className="animate-spin"
                    style={{ color: "var(--color-primary)" }}
                  />
                )}
              </span>

              {/* Step label */}
              <span
                className="text-sm"
                style={{
                  color: allDone
                    ? "var(--color-text)"
                    : "var(--color-text-muted)",
                  fontFamily: "var(--font-sans)",
                }}
              >
                {t(key)}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Mono sub-text with world metadata — only when result is available */}
      {result !== null && result !== undefined && (
        <div
          className="flex flex-col gap-1 pt-2 text-xs"
          style={{
            fontFamily: "var(--font-mono)",
            color: "var(--color-text-muted)",
            borderTop: "1px solid var(--color-border)",
          }}
        >
          <span>version: {result.version.raw ?? "unknown"}</span>
          {result.world.Entities && (
            <span>entities: {result.world.Entities.length}</span>
          )}
        </div>
      )}
    </div>
  );
}
