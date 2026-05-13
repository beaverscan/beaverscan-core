"use client";

// DropZone — landing hero upload area.
//
// Behaviour:
// - Idle:    dashed 2px primary border, no background tint.
// - Hover:   solid 2px primary border, 10% primary background tint (CSS color-mix).
// - Rejected: dashed 2px danger border, danger-colored message, auto-resets after 2.5s.
//
// On a valid file (single .timber, ≤80 MB):
//   1. setParsing(fileName)
//   2. parseTimber(buffer)   — dynamic import so the parser is NOT bundled in the landing chunk.
//   3. setReady / setError
//   4. router.push('/dashboard') or '/analyze/error'
//
// Accessibility: the root element is a <label> wrapping a visually-hidden <input type="file">.
// Tab → Enter opens the native file picker; mouse drag-and-drop also works.
// prefers-reduced-motion: bounce animation is disabled (globals.css already shortens all
// durations to 0.01ms when the media query is active, but we also guard inline).

import React, { useCallback, useRef, useState } from "react";
import { FileArchive, Waves, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useWorldActions } from "@/hooks/use-world";
import { cn } from "@/lib/utils";

// Maximum accepted file size in bytes.
const MAX_FILE_SIZE = 80 * 1024 * 1024;

type DropState = "idle" | "hover" | "rejected";

function isTimberFile(file: File): boolean {
  return file.name.toLowerCase().endsWith(".timber");
}

function isSizeValid(file: File): boolean {
  return file.size <= MAX_FILE_SIZE;
}

// Returns the first file from a DataTransfer, or null when there are no items.
// Multiple-file drops: only the first file is accepted. The rest are silently
// ignored — the UI presents a single-file upload metaphor and showing a "pick one"
// dialog would add unnecessary friction. If neither extension nor size validation
// passes for the first file we reject it and let the user try again.
function pickFirstFile(transfer: DataTransfer): File | null {
  if (transfer.files.length > 0) return transfer.files[0];
  // DataTransferItemList fallback (some browsers only populate items, not files,
  // during dragover — but for drop we always have files).
  if (transfer.items.length > 0) {
    const item = transfer.items[0];
    if (item.kind === "file") return item.getAsFile();
  }
  return null;
}

export function DropZone(): React.JSX.Element {
  const t = useTranslations("dropzone");
  const router = useRouter();
  const { setParsing, setReady, setError } = useWorldActions();

  const [dropState, setDropState] = useState<DropState>("idle");
  // Ref for the auto-reset timer so we can cancel it on the next dragenter.
  const rejectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const clearRejectTimer = useCallback(() => {
    if (rejectTimerRef.current !== null) {
      clearTimeout(rejectTimerRef.current);
      rejectTimerRef.current = null;
    }
  }, []);

  const reject = useCallback(() => {
    clearRejectTimer();
    setDropState("rejected");
    rejectTimerRef.current = setTimeout(() => {
      setDropState("idle");
    }, 2500);
  }, [clearRejectTimer]);

  const processFile = useCallback(
    async (file: File) => {
      if (!isTimberFile(file)) {
        reject();
        return;
      }
      if (!isSizeValid(file)) {
        reject();
        return;
      }

      setDropState("idle");
      setParsing(file.name);

      // Dynamic import: parseTimber lives in the parser chunk, which must NOT
      // be loaded on the landing page (PLAN.md §8 performance risk).
      const { parseTimber } = await import(
        "@/lib/timberborn/parser/index"
      );

      const buffer = await file.arrayBuffer();
      const result = parseTimber(buffer);

      if (result.ok) {
        setReady(result.value, file.name);
        router.push("/dashboard");
      } else {
        setError(result.error, file.name);
        router.push("/analyze/error");
      }
    },
    [setParsing, setReady, setError, reject, router]
  );

  // ── Drag-and-drop handlers ─────────────────────────────────────────────────

  const onDragEnter = useCallback(
    (e: React.DragEvent<HTMLLabelElement>) => {
      e.preventDefault();
      e.stopPropagation();
      clearRejectTimer();
      setDropState("hover");
    },
    [clearRejectTimer]
  );

  const onDragOver = useCallback(
    (e: React.DragEvent<HTMLLabelElement>) => {
      e.preventDefault();
      e.stopPropagation();
      // Keep hover state active while dragging over.
      if (dropState !== "hover") setDropState("hover");
    },
    [dropState]
  );

  const onDragLeave = useCallback(
    (e: React.DragEvent<HTMLLabelElement>) => {
      e.preventDefault();
      e.stopPropagation();
      // Only leave if we're exiting the label element itself (not a child).
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      setDropState("idle");
    },
    []
  );

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLLabelElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setDropState("idle");

      const file = pickFirstFile(e.dataTransfer);
      if (!file) return;

      void processFile(file);
    },
    [processFile]
  );

  // ── File input handler (click-to-browse) ──────────────────────────────────

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      // Reset input value so re-selecting the same file triggers onChange again.
      e.target.value = "";
      void processFile(file);
    },
    [processFile]
  );

  // ── Keyboard: Enter on the label should open the file picker ───────────────
  // The <label> wraps <input> so a click on the label already forwards to the
  // input. Enter on a focused <label> also triggers a click by default.
  // We handle keydown explicitly for Space as well (consistent with button UX).
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLLabelElement>) => {
      if (e.key === " ") {
        e.preventDefault();
        inputRef.current?.click();
      }
    },
    []
  );

  // ── Derived CSS state ──────────────────────────────────────────────────────

  const isHover = dropState === "hover";
  const isRejected = dropState === "rejected";

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Main drop area — a <label> makes the entire zone clickable for the
          hidden file input, while still being keyboard-focusable and drag-able. */}
      <label
        // Announce state changes to assistive technology via role="region" +
        // aria-label. Using a <label> is intentional — it forward-activates the
        // file input without any JS click forwarding.
        role="region"
        aria-label={
          isRejected
            ? t("rejected")
            : isHover
            ? t("hover")
            : t("idle")
        }
        tabIndex={0}
        onKeyDown={onKeyDown}
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={cn(
          // Base: generous padding, rounded card, cursor pointer, full flex center.
          "relative flex w-full max-w-2xl cursor-pointer flex-col items-center justify-center",
          "gap-4 rounded-[var(--radius-card)] px-8 py-12",
          "border-2 border-dashed",
          "transition-colors duration-200",
          // Focus ring — 2px primary with 2px offset (WCAG 2.1 AA, design §2.5).
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2",
          // State-based styling.
          isRejected && [
            "border-[var(--color-danger)]",
            "bg-transparent",
          ],
          isHover && [
            "border-solid border-[var(--color-primary)]",
            // color-mix is supported in all modern browsers (Chromium 111+, Firefox 113+,
            // Safari 16.2+) and in Tailwind v4 CSS-in-CSS processing.
            "bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)]",
          ],
          !isHover && !isRejected && [
            "border-[var(--color-primary)]",
            "bg-transparent",
          ]
        )}
        style={
          // Bounce animation on idle → triggered by removing the class.
          // Respects prefers-reduced-motion (globals.css shortens all
          // animation durations to 0.01ms when the media query is active).
          dropState === "idle"
            ? { animation: "none" }
            : {}
        }
      >
        {/* Icon cluster */}
        <div
          className="flex items-center gap-2"
          aria-hidden
          style={{ color: isRejected ? "var(--color-danger)" : "var(--color-primary)" }}
        >
          <FileArchive size={32} strokeWidth={1.5} />
          <Waves size={28} strokeWidth={1.5} />
        </div>

        {/* Primary text */}
        <p
          className="text-center text-base font-medium"
          style={{
            color: isRejected ? "var(--color-danger)" : "var(--color-text)",
          }}
        >
          {isRejected ? t("rejected") : isHover ? t("hover") : t("idle")}
        </p>

        {/* Hint — mono, muted, only shown in idle/hover */}
        {!isRejected && (
          <p
            className="text-center text-sm"
            style={{
              fontFamily: "var(--font-mono)",
              color: "var(--color-text-muted)",
            }}
          >
            {t("hint")}
          </p>
        )}

        {/* Visually-hidden file input — focuseable via the wrapping label */}
        <input
          ref={inputRef}
          type="file"
          accept=".timber"
          onChange={onInputChange}
          className="sr-only"
          aria-hidden
          tabIndex={-1}
        />
      </label>

      {/* Privacy chip — below the drop zone */}
      {/* TODO: add tooltip with extended privacy explanation (i18n key: dropzone.privacyChipTooltip) */}
      <div
        className="flex items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1.5 text-sm font-medium"
        style={{
          background: "color-mix(in srgb, var(--color-accent) 12%, transparent)",
          color: "var(--color-accent)",
          border: "1px solid color-mix(in srgb, var(--color-accent) 30%, transparent)",
        }}
      >
        <Lock size={14} strokeWidth={1.5} aria-hidden />
        <span>{t("privacyChip")}</span>
      </div>
    </div>
  );
}
