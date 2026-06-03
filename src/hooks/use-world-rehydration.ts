"use client";

/**
 * use-world-rehydration.ts
 *
 * Rehydrates the world store from IndexedDB when the store is empty (status === 'idle').
 * Called once by the dashboard layout client wrapper (RehydrationGate) on mount.
 *
 * Flow:
 *   1. On mount: if status !== 'idle', the store already has data — do nothing.
 *   2. Set status to 'rehydrating' to show a brief loading state (avoids empty→data flash).
 *   3. loadSession() — reads the SessionRecord from IDB.
 *   4a. If a record exists: parse worldJson + versionJson, call setReady.
 *   4b. If no record (fresh session or cleared): reset back to 'idle' (shows empty state).
 *   5. On any error: reset to 'idle' — do not crash, fall back to empty state.
 *
 * Implementation note: the effect runs only on mount (empty dep array) and reads the
 * current status via a ref snapshot at the moment the effect runs. This avoids an
 * infinite loop that would occur if `status` were in the dep array:
 *   idle → setRehydrating (rehydrating) → no session → reset (idle) → re-triggers → …
 *
 * This hook has no return value; it only drives store side-effects.
 * Callers render their loading skeleton when status === 'rehydrating'.
 */

import { useEffect, useRef } from "react";
import { useWorldStore } from "@/stores/world-store";
import { loadSession } from "@/lib/session-store";
import type { ParseResult } from "@/lib/timberborn/parser";
import type { WorldFile } from "@/lib/timberborn/types";
import type { VersionInfo } from "@/lib/timberborn/parser/version";

export function useWorldRehydration(): void {
  // Read the current status at mount time via a ref so we don't add it to deps.
  const statusRef = useRef(useWorldStore.getState().status);
  const setRehydrating = useWorldStore((s) => s.setRehydrating);
  const setReady = useWorldStore((s) => s.setReady);
  const reset = useWorldStore((s) => s.reset);

  useEffect(() => {
    // Refresh the ref to the actual current status at effect execution time.
    statusRef.current = useWorldStore.getState().status;

    // Only attempt rehydration when the store is completely empty on mount.
    if (statusRef.current !== "idle") return;

    let cancelled = false;

    async function rehydrate(): Promise<void> {
      // Signal a brief loading state before the async IDB read.
      setRehydrating();

      try {
        const record = await loadSession();

        if (cancelled) return;

        if (record === null) {
          // No persisted session — return to idle (empty state is correct here).
          reset();
          return;
        }

        // Parse the stored JSON back into live objects.
        // These JSON.parse calls may throw if the stored data is corrupt.
        const world = JSON.parse(record.worldJson) as WorldFile;
        const version = JSON.parse(record.versionJson) as VersionInfo;

        if (cancelled) return;

        const parseResult: ParseResult = {
          world,
          version,
          warnings: record.warnings,
          auxiliaries: {},
        };

        // setReady will also attempt to re-persist the entry (idempotent overwrite),
        // which is fine — the content is identical to what was already stored.
        setReady(parseResult, record.fileName);
      } catch {
        // Corrupt IDB data, JSON.parse failure, or IDB unavailable.
        // Fall back to the idle/empty state — do not crash.
        if (!cancelled) reset();
      }
    }

    void rehydrate();

    return () => {
      cancelled = true;
    };
  // Empty dep array: the effect runs once on mount. The store actions (setRehydrating,
  // setReady, reset) are Zustand stable refs — they do not change between renders.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
