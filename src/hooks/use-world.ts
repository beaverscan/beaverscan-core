"use client";

// Selectors on top of useWorldStore so that individual components only
// subscribe to the slice they need — avoids global re-renders when an
// unrelated field changes (e.g. a status subscriber does not re-render
// when fileName updates).
//
// 'rehydrating' is a transient status added for IndexedDB session restore:
// it appears briefly between 'idle' and 'ready' when the dashboard is loaded
// via a hard reload or deep-link and a session exists in IndexedDB. Components
// that branch on status should treat 'rehydrating' similarly to 'parsing' —
// i.e. show a loading skeleton rather than the empty state.

import { useWorldStore, type WorldStatus } from "@/stores/world-store";
import type { ParseResult, TimberError } from "@/lib/timberborn/parser";

/** Returns only the current WorldStatus. Re-renders when status changes. */
export function useWorldStatus(): WorldStatus {
  return useWorldStore((s) => s.status);
}

/** Returns the ParseResult once parsing succeeds, or null otherwise. */
export function useWorldResult(): ParseResult | null {
  return useWorldStore((s) => s.result);
}

/** Returns the TimberError when status === 'error', or null otherwise. */
export function useWorldError(): TimberError | null {
  return useWorldStore((s) => s.error);
}

/** Returns the file name that was loaded, or null when idle/pre-parse. */
export function useWorldFileName(): string | null {
  return useWorldStore((s) => s.fileName);
}

/** Returns stable action references (never changes between renders). */
export function useWorldActions(): {
  setParsing: (fileName: string) => void;
  setReady: (result: ParseResult, fileName: string) => void;
  setError: (error: TimberError, fileName: string) => void;
  reset: () => void;
} {
  // Action references from Zustand are stable — create() binds them once.
  // Destructuring here gives callers a plain object with no store subscription
  // aside from the four function references, which never change.
  const setParsing = useWorldStore((s) => s.setParsing);
  const setReady = useWorldStore((s) => s.setReady);
  const setError = useWorldStore((s) => s.setError);
  const reset = useWorldStore((s) => s.reset);
  return { setParsing, setReady, setError, reset };
}

// Re-export WorldStatus so consumers only need one import path.
export type { WorldStatus };
