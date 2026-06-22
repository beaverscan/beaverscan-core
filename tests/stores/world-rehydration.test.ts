// @vitest-environment jsdom
//
// Tests for the IndexedDB session persistence and rehydration flow.
//
// MOCKING STRATEGY:
// - @/lib/session-store is mocked so tests don't hit real IndexedDB (jsdom stubs IDB).
// - We test world-store.ts actions directly (no React rendering needed for persistence).
// - useWorldRehydration is tested via renderHook from @testing-library/react.
//
// COVERAGE:
// 1. world-store.setReady calls persistSession.
// 2. world-store.reset calls clearSession.
// 3. useWorldRehydration sets status 'rehydrating', then 'ready' when a session exists.
// 4. useWorldRehydration falls back to 'idle' when no session exists.
// 5. useWorldRehydration falls back to 'idle' on IDB error.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

// ---------------------------------------------------------------------------
// Guard: skip when not running inside Vitest.
// ---------------------------------------------------------------------------

const isVitest = typeof process !== "undefined" && !!process.env.VITEST;

// ---------------------------------------------------------------------------
// Mocks — vi.mock calls are hoisted by Vitest to the top of the module, so
// they take effect before any static import resolves. We use module-level
// variables to track calls without needing vi.fn() inside the factory.
// ---------------------------------------------------------------------------

const mockPersistSession = vi.fn().mockResolvedValue(undefined);
const mockClearSession = vi.fn().mockResolvedValue(undefined);
const mockLoadSession = vi.fn<(...args: unknown[]) => Promise<null | {
  worldJson: string;
  fileName: string;
  versionJson: string;
  warnings: string[];
}>>().mockResolvedValue(null);

vi.mock("@/lib/session-store", () => ({
  persistSession: (...args: unknown[]) => mockPersistSession(...args),
  clearSession: (...args: unknown[]) => mockClearSession(...args),
  loadSession: (...args: unknown[]) => mockLoadSession(...args),
}));

// ---------------------------------------------------------------------------
// Imports after mocks.
// ---------------------------------------------------------------------------

import { useWorldStore } from "@/stores/world-store";
import { useWorldRehydration } from "@/hooks/use-world-rehydration";
import { buildFakeWorldJsonText } from "../../scripts/build-fake-timber";
import type { ParseResult } from "@/lib/timberborn/parser";
import type { WorldFile } from "@/lib/timberborn/types";
import { classifyGameVersion } from "@/lib/timberborn/parser/version";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildFakeParseResult(worldJsonText: string): ParseResult {
  const world = JSON.parse(worldJsonText) as WorldFile;
  const version = classifyGameVersion(world.GameVersion);
  return {
    world,
    version,
    warnings: version.warning ? [version.warning] : [],
    auxiliaries: {},
  };
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  useWorldStore.getState().reset();
  vi.clearAllMocks();
  // Re-apply default (null) return after clearAllMocks resets it.
  mockLoadSession.mockResolvedValue(null);
});

afterEach(() => {
  useWorldStore.getState().reset();
});

// ---------------------------------------------------------------------------
// Tests: world-store.ts persistence actions
// ---------------------------------------------------------------------------

describe("world-store — IndexedDB persistence", () => {
  it.skipIf(!isVitest)(
    "setReady calls persistSession with worldJson, fileName, versionJson, warnings",
    async () => {
      const jsonText = buildFakeWorldJsonText({ dayNumber: 10 });
      const parseResult = buildFakeParseResult(jsonText);

      useWorldStore.getState().setReady(parseResult, "test.timber");

      // persistSession is called asynchronously inside setReady (fire-and-forget).
      // We wait a tick for the microtask queue to flush.
      await new Promise((r) => setTimeout(r, 20));

      expect(mockPersistSession).toHaveBeenCalledOnce();

      const callArgs = mockPersistSession.mock.calls[0][0] as {
        worldJson: string;
        fileName: string;
        versionJson: string;
        warnings: string[];
      };

      expect(callArgs.fileName).toBe("test.timber");
      expect(typeof callArgs.worldJson).toBe("string");
      expect(typeof callArgs.versionJson).toBe("string");
      expect(Array.isArray(callArgs.warnings)).toBe(true);

      // Verify worldJson round-trips to the same world object.
      const roundTripped = JSON.parse(callArgs.worldJson) as WorldFile;
      expect(roundTripped.GameVersion).toBe(parseResult.world.GameVersion);
    }
  );

  it.skipIf(!isVitest)(
    "reset calls clearSession to remove the persisted entry",
    async () => {
      const jsonText = buildFakeWorldJsonText({ dayNumber: 5 });
      const parseResult = buildFakeParseResult(jsonText);

      useWorldStore.getState().setReady(parseResult, "to-clear.timber");
      await new Promise((r) => setTimeout(r, 20));

      vi.clearAllMocks();
      mockLoadSession.mockResolvedValue(null);

      useWorldStore.getState().reset();

      await new Promise((r) => setTimeout(r, 20));
      expect(mockClearSession).toHaveBeenCalledOnce();

      // Store state must be back to idle.
      expect(useWorldStore.getState().status).toBe("idle");
      expect(useWorldStore.getState().result).toBeNull();
    }
  );

  it.skipIf(!isVitest)(
    "setReady overwrites previous session (new upload replaces old entry)",
    async () => {
      const parse1 = buildFakeParseResult(buildFakeWorldJsonText({ dayNumber: 1 }));
      const parse2 = buildFakeParseResult(buildFakeWorldJsonText({ dayNumber: 2 }));

      useWorldStore.getState().setReady(parse1, "save-1.timber");
      await new Promise((r) => setTimeout(r, 20));

      useWorldStore.getState().setReady(parse2, "save-2.timber");
      await new Promise((r) => setTimeout(r, 20));

      // persistSession called twice — second call overwrites the first in IDB.
      expect(mockPersistSession).toHaveBeenCalledTimes(2);

      const lastCall = mockPersistSession.mock.calls[1][0] as { fileName: string };
      expect(lastCall.fileName).toBe("save-2.timber");
    }
  );
});

// ---------------------------------------------------------------------------
// Tests: use-world-rehydration hook
// ---------------------------------------------------------------------------

describe("useWorldRehydration — hook behaviour", () => {
  beforeEach(() => {
    useWorldStore.getState().reset();
    vi.clearAllMocks();
    mockLoadSession.mockResolvedValue(null);
  });

  it.skipIf(!isVitest)(
    "transitions to 'ready' when a session record exists in IDB",
    async () => {
      const fakeWorld = buildFakeWorldJsonText({ dayNumber: 42 });
      const fakeVersion = classifyGameVersion("1.0.13.1");

      mockLoadSession.mockResolvedValueOnce({
        worldJson: fakeWorld,
        fileName: "reload.timber",
        versionJson: JSON.stringify(fakeVersion),
        warnings: [],
      });

      const { unmount } = renderHook(() => useWorldRehydration());

      // Wait for the async rehydration to complete.
      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });

      const state = useWorldStore.getState();
      expect(state.status).toBe("ready");
      expect(state.result).not.toBeNull();
      expect(state.fileName).toBe("reload.timber");

      unmount();
    }
  );

  it.skipIf(!isVitest)(
    "returns to 'idle' (empty state) when no session exists in IDB",
    async () => {
      mockLoadSession.mockResolvedValueOnce(null);

      const { unmount } = renderHook(() => useWorldRehydration());

      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });

      expect(useWorldStore.getState().status).toBe("idle");
      expect(useWorldStore.getState().result).toBeNull();

      unmount();
    }
  );

  it.skipIf(!isVitest)(
    "falls back to 'idle' if loadSession rejects (IDB error)",
    async () => {
      mockLoadSession.mockRejectedValueOnce(new Error("IDB unavailable"));

      const { unmount } = renderHook(() => useWorldRehydration());

      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });

      // Error must not propagate — store gracefully falls back to idle.
      expect(useWorldStore.getState().status).toBe("idle");

      unmount();
    }
  );

  it.skipIf(!isVitest)(
    "does nothing when status is already 'ready' (store has data, no rehydration needed)",
    async () => {
      // Pre-load the store with a result.
      const parse = buildFakeParseResult(buildFakeWorldJsonText({ dayNumber: 10 }));
      useWorldStore.getState().setReady(parse, "existing.timber");
      await new Promise((r) => setTimeout(r, 20));
      vi.clearAllMocks();
      mockLoadSession.mockResolvedValue(null);

      const { unmount } = renderHook(() => useWorldRehydration());

      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });

      // loadSession must NOT be called when status was already 'ready'.
      expect(mockLoadSession).not.toHaveBeenCalled();
      expect(useWorldStore.getState().status).toBe("ready");

      unmount();
    }
  );

  it.skipIf(!isVitest)(
    "falls back to 'idle' if stored worldJson is corrupt JSON",
    async () => {
      mockLoadSession.mockResolvedValueOnce({
        worldJson: "not-valid-json{{{",
        fileName: "corrupt.timber",
        versionJson: JSON.stringify(classifyGameVersion("1.0.13.1")),
        warnings: [],
      });

      const { unmount } = renderHook(() => useWorldRehydration());

      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });

      // JSON.parse throws — hook must catch it and fall back to idle.
      expect(useWorldStore.getState().status).toBe("idle");

      unmount();
    }
  );
});
