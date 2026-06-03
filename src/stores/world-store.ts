import { create } from "zustand";
import type { ParseResult, TimberError } from "@/lib/timberborn/parser";

// WHY IndexedDB persistence:
// The .timber file is parsed entirely client-side and the result lives in memory.
// A hard reload or deep-link (e.g. /dashboard/survival) would previously drop the
// store and show an empty state, forcing re-upload. We now persist the ParseResult
// to IndexedDB so the session survives a reload within the same device.
//
// Privacy contract (unchanged): the blob persists ONLY on this device.
// Nothing is uploaded unless the user explicitly clicks "Share".
// Clearing happens on "Load another save" (reset action) and on every new upload
// (setReady overwrites the previous entry). No accumulation of saves.
//
// sessionStorage (~5MB) was ruled out: large saves (256×256) can produce world.json
// strings of ~80MB. IndexedDB has no spec-enforced limit and handles this gracefully.
//
// The session-store module is imported statically so the mock in tests intercepts it
// correctly without dynamic import complications.

import { persistSession, clearSession } from "@/lib/session-store";

export type WorldStatus = "idle" | "parsing" | "ready" | "error" | "rehydrating";

interface WorldStore {
  status: WorldStatus;
  result: ParseResult | null;
  error: TimberError | null;
  fileName: string | null;
  setParsing: (fileName: string) => void;
  setReady: (result: ParseResult, fileName: string) => void;
  setError: (error: TimberError, fileName: string) => void;
  reset: () => void;
  setRehydrating: () => void;
}

export const useWorldStore = create<WorldStore>((set) => ({
  status: "idle",
  result: null,
  error: null,
  fileName: null,

  setParsing: (fileName) =>
    set({ status: "parsing", fileName, error: null }),

  setReady: (result, fileName) => {
    set({ status: "ready", result, fileName, error: null });

    // Persist the session asynchronously so a hard reload can rehydrate it.
    // Fire-and-forget — a failure here only means no persistence, not a crash.
    void persistSession({
      worldJson: JSON.stringify(result.world),
      fileName,
      versionJson: JSON.stringify(result.version),
      warnings: result.warnings,
    }).catch(() => {
      // IDB unavailable or quota exceeded — session remains live in memory only.
    });
  },

  setError: (error, fileName) =>
    set({ status: "error", error, fileName, result: null }),

  reset: () => {
    set({ status: "idle", result: null, error: null, fileName: null });

    // Clear persisted session so the next hard reload starts fresh.
    void clearSession().catch(() => {
      // IDB unavailable — ignore, no persisted entry to clear.
    });
  },

  setRehydrating: () =>
    set({ status: "rehydrating" }),
}));
