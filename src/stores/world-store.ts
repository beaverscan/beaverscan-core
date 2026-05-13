import { create } from "zustand";
import type { ParseResult, TimberError } from "@/lib/timberborn/parser";

// WHY no localStorage persist: the .timber file is parsed entirely client-side
// and the result lives only in memory. A refresh forces re-upload by design —
// this is the privacy guarantee documented in PLAN.md §10.
// Using zustand/middleware (persist) here would silently break that contract.

export type WorldStatus = "idle" | "parsing" | "ready" | "error";

interface WorldStore {
  status: WorldStatus;
  result: ParseResult | null;
  error: TimberError | null;
  fileName: string | null;
  setParsing: (fileName: string) => void;
  setReady: (result: ParseResult, fileName: string) => void;
  setError: (error: TimberError, fileName: string) => void;
  reset: () => void;
}

export const useWorldStore = create<WorldStore>((set) => ({
  status: "idle",
  result: null,
  error: null,
  fileName: null,

  setParsing: (fileName) =>
    set({ status: "parsing", fileName, error: null }),

  setReady: (result, fileName) =>
    set({ status: "ready", result, fileName, error: null }),

  setError: (error, fileName) =>
    set({ status: "error", error, fileName, result: null }),

  reset: () =>
    set({ status: "idle", result: null, error: null, fileName: null }),
}));
