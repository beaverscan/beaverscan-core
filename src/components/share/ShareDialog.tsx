// @vitest-environment jsdom
// Note: the environment docblock above is intentionally absent here because this is
// the component, not the test. The test file carries the docblock.
"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { CheckIcon, CopyIcon, ExternalLinkIcon, Loader2Icon } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { derivePayloadForShare, compressSharePayload, MAX_PAYLOAD_SIZE_BYTES } from "@/lib/share";
import type { ProductionBalance, DroughtSummary, PowerSummary, Postmortem } from "@/lib/share";
import type { SharePayloadV1 } from "@/lib/share";
import type { WorldFile } from "@/lib/timberborn/types";

// ---------------------------------------------------------------------------
// Public props interface
// ---------------------------------------------------------------------------

export interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  world: WorldFile;
  production: ProductionBalance;
  drought: DroughtSummary;
  power: PowerSummary;
  postmortem: Postmortem | null;
  /**
   * Base URL for the API server.
   * Decision: this is an optional prop with a sensible default from env var.
   * In production: set NEXT_PUBLIC_BEAVERSCAN_API_BASE.
   * In dev: defaults to http://localhost:3001.
   * This allows beaverscan-app to inject its own base URL without hardcoding.
   */
  apiBaseUrl?: string;
}

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

type DialogPhase = "form" | "submitting" | "success" | "error";

interface SuccessData {
  shareId: string;
  url: string;
  expiresAt: string;
  deleteToken: string;
}

interface ShareOptions {
  includeSettlementName: boolean;
  includeTimestamps: boolean;
  includePostmortem: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getApiBaseUrl(prop?: string): string {
  if (prop) return prop;
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_BEAVERSCAN_API_BASE) {
    return process.env.NEXT_PUBLIC_BEAVERSCAN_API_BASE;
  }
  return "http://localhost:3001";
}

type ShareErrorKey =
  | "errors.network"
  | "errors.invalid"
  | "errors.turnstile"
  | "errors.tooLarge"
  | "errors.rateLimit"
  | "errors.server";

function mapStatusToErrorKey(status: number | null): ShareErrorKey {
  if (status === null) return "errors.network";
  if (status === 400) return "errors.invalid";
  if (status === 401) return "errors.turnstile";
  if (status === 413) return "errors.tooLarge";
  if (status === 429) return "errors.rateLimit";
  return "errors.server";
}

async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for older browsers
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

interface CopyButtonProps extends React.ComponentProps<"button"> {
  value: string;
  label: string;
  copiedLabel: string;
}

const CopyButton = React.forwardRef<HTMLButtonElement, CopyButtonProps>(
  function CopyButton({ value, label, copiedLabel, className, ...rest }, ref) {
    const [copied, setCopied] = React.useState(false);

    async function handleCopy() {
      try {
        await copyToClipboard(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // Copy failed silently — user can manually select the text
      }
    }

    return (
      <>
        <span aria-live="polite" className="sr-only">
          {copied ? copiedLabel : ""}
        </span>
        <Button
          ref={ref}
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCopy}
          className={cn("shrink-0", className)}
          aria-label={copied ? copiedLabel : label}
          {...rest}
        >
          {copied ? (
            <CheckIcon className="size-3.5" aria-hidden="true" />
          ) : (
            <CopyIcon className="size-3.5" aria-hidden="true" />
          )}
          <span>{copied ? copiedLabel : label}</span>
        </Button>
      </>
    );
  }
);

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function ShareDialog({
  open,
  onOpenChange,
  world,
  production,
  drought,
  power,
  postmortem,
  apiBaseUrl,
}: ShareDialogProps) {
  const t = useTranslations("share");

  const [options, setOptions] = React.useState<ShareOptions>({
    includeSettlementName: false,
    includeTimestamps: false,
    includePostmortem: false,
  });
  const [phase, setPhase] = React.useState<DialogPhase>("form");
  const [successData, setSuccessData] = React.useState<SuccessData | null>(null);
  const [errorStatus, setErrorStatus] = React.useState<number | null>(null);

  // Refs for focus management
  const firstToggleRef = React.useRef<HTMLInputElement>(null);
  const copyUrlButtonRef = React.useRef<HTMLButtonElement>(null);

  // Focus first toggle when dialog opens
  React.useEffect(() => {
    if (open && phase === "form") {
      // Small delay to ensure dialog is mounted and visible
      const id = setTimeout(() => firstToggleRef.current?.focus(), 50);
      return () => clearTimeout(id);
    }
  }, [open, phase]);

  // Focus copy URL button when success state is reached
  React.useEffect(() => {
    if (phase === "success") {
      const id = setTimeout(() => copyUrlButtonRef.current?.focus(), 50);
      return () => clearTimeout(id);
    }
  }, [phase]);

  // Reset form state when the dialog transitions from closed to open.
  // This effect synchronizes with the external `open` prop (controlled by the parent),
  // not with derived React state. The setState calls restore the form to a clean
  // slate each time the user reopens the dialog (same pattern as theme-toggle.tsx).
  React.useEffect(() => {
    if (!open) return;
    // reason: syncing to external `open` prop, not cascading from internal state
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("form");
    setSuccessData(null);
    setErrorStatus(null);
    setOptions({
      includeSettlementName: false,
      includeTimestamps: false,
      includePostmortem: false,
    });
  }, [open]);

  // ---------------------------------------------------------------------------
  // Derived preview data (computed on every toggle change)
  // ---------------------------------------------------------------------------

  const previewPayload = React.useMemo<SharePayloadV1 | null>(() => {
    try {
      return derivePayloadForShare(
        { world, production, drought, power, postmortem },
        options
      );
    } catch {
      return null;
    }
  }, [world, production, drought, power, postmortem, options]);

  const payloadSizeKb = React.useMemo<number | null>(() => {
    if (!previewPayload) return null;
    try {
      const compressed = compressSharePayload(previewPayload);
      return Math.round(compressed.byteLength / 1024);
    } catch {
      // PayloadTooLargeError — still compute raw size for the "too large" message
      try {
        const json = JSON.stringify(previewPayload);
        const encoded = new TextEncoder().encode(json);
        return Math.round(encoded.byteLength / 1024);
      } catch {
        return null;
      }
    }
  }, [previewPayload]);

  const isPayloadTooLarge = React.useMemo<boolean>(() => {
    if (!previewPayload) return false;
    try {
      const compressed = compressSharePayload(previewPayload);
      return compressed.byteLength > MAX_PAYLOAD_SIZE_BYTES;
    } catch {
      return true;
    }
  }, [previewPayload]);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  function handleToggle(key: keyof ShareOptions) {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleShare() {
    if (!previewPayload || isPayloadTooLarge) return;

    setPhase("submitting");

    let compressed: Uint8Array;
    try {
      compressed = compressSharePayload(previewPayload);
    } catch {
      setErrorStatus(413);
      setPhase("error");
      return;
    }

    const base = getApiBaseUrl(apiBaseUrl);

    try {
      // Use .buffer to get the underlying ArrayBuffer — TypeScript's BodyInit
      // accepts ArrayBuffer but not Uint8Array directly in strict mode.
      const res = await fetch(`${base}/api/share`, {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Encoding": "gzip",
        },
        body: compressed.buffer as ArrayBuffer,
      });

      if (!res.ok) {
        setErrorStatus(res.status);
        setPhase("error");
        return;
      }

      const data = (await res.json()) as {
        shareId: string;
        url: string;
        expiresAt: string;
        deleteToken: string;
      };

      setSuccessData(data);
      setPhase("success");
    } catch {
      // Network error
      setErrorStatus(null);
      setPhase("error");
    }
  }

  function handleRetry() {
    setPhase("form");
    setErrorStatus(null);
  }

  // ---------------------------------------------------------------------------
  // Render helpers
  // ---------------------------------------------------------------------------

  const descriptionId = "share-dialog-description";
  const errorId = "share-dialog-error";

  function renderForm() {
    const colonyDay = previewPayload?.meta.colonyDay;
    const populationTotal = previewPayload?.meta.population.total ?? 0;
    const settlementName = previewPayload?.meta.settlementName;
    const postmortemIncluded = previewPayload?.options.includePostmortem ?? false;

    return (
      <>
        <DialogHeader>
          <DialogTitle>{t("dialog.title")}</DialogTitle>
          <DialogDescription id={descriptionId}>
            {t("dialog.description")}
          </DialogDescription>
        </DialogHeader>

        {/* Options */}
        <div className="flex flex-col gap-3" role="group" aria-labelledby={descriptionId}>
          {/* includeSettlementName */}
          <label className="flex cursor-pointer items-center gap-3 text-sm text-[var(--color-text)]">
            <input
              ref={firstToggleRef}
              type="checkbox"
              checked={options.includeSettlementName}
              onChange={() => handleToggle("includeSettlementName")}
              className="size-4 rounded accent-[var(--color-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2"
            />
            {t("options.includeSettlementName")}
          </label>

          {/* includeTimestamps */}
          <label className="flex cursor-pointer items-center gap-3 text-sm text-[var(--color-text)]">
            <input
              type="checkbox"
              checked={options.includeTimestamps}
              onChange={() => handleToggle("includeTimestamps")}
              className="size-4 rounded accent-[var(--color-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2"
            />
            {t("options.includeTimestamps")}
          </label>

          {/* includePostmortem — disabled when postmortem is null */}
          {postmortem === null ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="flex items-center gap-3 text-sm text-[var(--color-text-muted)] cursor-not-allowed">
                    <input
                      type="checkbox"
                      checked={false}
                      disabled
                      aria-disabled="true"
                      className="size-4 rounded accent-[var(--color-primary)] opacity-40 cursor-not-allowed"
                      aria-label={t("options.includePostmortem")}
                    />
                    {t("options.includePostmortem")}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {t("options.postmortemDisabled")}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : (
            <label className="flex cursor-pointer items-center gap-3 text-sm text-[var(--color-text)]">
              <input
                type="checkbox"
                checked={options.includePostmortem}
                onChange={() => handleToggle("includePostmortem")}
                className="size-4 rounded accent-[var(--color-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2"
              />
              {t("options.includePostmortem")}
            </label>
          )}
        </div>

        {/* Preview card */}
        <Card className="gap-3 py-4">
          <CardContent className="flex flex-col gap-1.5 text-sm">
            <p className="font-semibold text-[var(--color-text)]">{t("preview.title")}</p>
            <p className="text-[var(--color-text-muted)]">
              {options.includeSettlementName && settlementName
                ? settlementName
                : t("preview.settlementHidden")}
            </p>
            {colonyDay !== undefined && (
              <p className="text-[var(--color-text-muted)]">
                {t("preview.colonyDay", { day: colonyDay })}
              </p>
            )}
            <p className="text-[var(--color-text-muted)]">
              {t("preview.beavers", { n: populationTotal })}
            </p>
            <p className="text-[var(--color-text-muted)]">
              {postmortemIncluded ? t("preview.postmortemYes") : t("preview.postmortemNo")}
            </p>
            {payloadSizeKb !== null && (
              <p className="font-mono text-xs text-[var(--color-text-muted)]">
                {t("preview.size", { kb: payloadSizeKb })}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Too large error inline */}
        {isPayloadTooLarge && (
          <p
            role="alert"
            className="text-sm text-[var(--color-danger)]"
          >
            {t("errors.tooLarge")}
          </p>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t("actions.cancel")}
          </Button>
          <Button
            type="button"
            onClick={handleShare}
            disabled={isPayloadTooLarge || !previewPayload}
          >
            {t("actions.share")}
          </Button>
        </DialogFooter>
      </>
    );
  }

  function renderSubmitting() {
    return (
      <div className="flex flex-col items-center gap-4 py-8" aria-live="polite" aria-busy="true">
        <Loader2Icon className="size-8 animate-spin text-[var(--color-primary)]" aria-hidden="true" />
        <p className="text-sm text-[var(--color-text-muted)]">
          {t("actions.uploading")}
        </p>
      </div>
    );
  }

  function renderSuccess() {
    if (!successData) return null;
    const fullUrl = successData.url.startsWith("http")
      ? successData.url
      : `${getApiBaseUrl(apiBaseUrl)}${successData.url}`;

    return (
      <>
        <DialogHeader>
          <DialogTitle>{t("success.title")}</DialogTitle>
        </DialogHeader>

        {/* URL */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
            {t("success.urlLabel")}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={fullUrl}
              className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm font-mono text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2"
              aria-label={t("success.urlLabel")}
              onFocus={(e) => e.currentTarget.select()}
            />
            <CopyButton
              ref={copyUrlButtonRef}
              value={fullUrl}
              label={t("actions.copyUrl")}
              copiedLabel={t("actions.copied")}
            />
          </div>
        </div>

        {/* Delete token */}
        <div className="flex flex-col gap-2">
          <p
            className="rounded-md border border-[var(--color-warning,_#d97706)] bg-[var(--color-warning-surface,_#fef3c7)] px-3 py-2 text-xs text-[var(--color-warning-text,_#92400e)] font-medium"
            role="alert"
          >
            {t("success.tokenWarning")}
          </p>
          <label className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
            {t("success.tokenLabel")}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={successData.deleteToken}
              className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm font-mono text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2"
              aria-label={t("success.tokenLabel")}
              onFocus={(e) => e.currentTarget.select()}
            />
            <CopyButton
              value={successData.deleteToken}
              label={t("actions.copyToken")}
              copiedLabel={t("actions.copied")}
            />
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            asChild
          >
            <a href={fullUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
              {t("actions.openShare")}
            </a>
          </Button>
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
          >
            {t("actions.done")}
          </Button>
        </DialogFooter>
      </>
    );
  }

  function renderError() {
    const errorKey = mapStatusToErrorKey(errorStatus);
    return (
      <>
        <DialogHeader>
          <DialogTitle>{t("dialog.title")}</DialogTitle>
        </DialogHeader>

        <div
          id={errorId}
          role="alert"
          className="rounded-md border border-[var(--color-danger)] bg-[var(--color-danger-surface,_#fef2f2)] px-4 py-3 text-sm text-[var(--color-danger)]"
        >
          {t(errorKey)}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t("actions.cancel")}
          </Button>
          <Button type="button" onClick={handleRetry}>
            {t("actions.retry")}
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={phase === "error" ? errorId : descriptionId}
        showCloseButton={phase !== "submitting"}
      >
        {phase === "form" && renderForm()}
        {phase === "submitting" && renderSubmitting()}
        {phase === "success" && renderSuccess()}
        {phase === "error" && renderError()}
      </DialogContent>
    </Dialog>
  );
}
