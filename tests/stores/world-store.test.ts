import { describe, it, expect, beforeEach } from "vitest";
import { useWorldStore } from "@/stores/world-store";
import type { ParseResult, TimberError } from "@/lib/timberborn/parser";
import type { WorldFile } from "@/lib/timberborn/types";

// ---------------------------------------------------------------------------
// Minimal fixture objects — just enough to satisfy the TypeScript types.
// ---------------------------------------------------------------------------

const fakeWorld: WorldFile = {
  GameVersion: "1.0.13.1",
  Singletons: {} as WorldFile["Singletons"],
  Entities: [],
};

const fakeParseResult: ParseResult = {
  world: fakeWorld,
  version: { status: "supported", raw: "1.0.13.1", warning: null },
  warnings: [],
  auxiliaries: {},
};

const fakeError: TimberError = {
  kind: "corrupt-zip",
  message: "test error",
};

// ---------------------------------------------------------------------------
// Reset before every test so each test gets a fresh store.
// Using reset() defined on the store itself — it sets back to initial state.
// ---------------------------------------------------------------------------

beforeEach(() => {
  useWorldStore.getState().reset();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("world-store", () => {
  it("starts in idle state with all fields null", () => {
    const state = useWorldStore.getState();
    expect(state.status).toBe("idle");
    expect(state.result).toBeNull();
    expect(state.error).toBeNull();
    expect(state.fileName).toBeNull();
  });

  it("setParsing transitions to parsing state and sets fileName", () => {
    useWorldStore.getState().setParsing("my-save.timber");
    const state = useWorldStore.getState();
    expect(state.status).toBe("parsing");
    expect(state.fileName).toBe("my-save.timber");
    // error is cleared on setParsing
    expect(state.error).toBeNull();
  });

  it("setReady transitions to ready state, stores result, and clears error", () => {
    // First set an error so we can confirm it is cleared.
    useWorldStore.getState().setError(fakeError, "broken.timber");
    expect(useWorldStore.getState().error).not.toBeNull();

    useWorldStore.getState().setReady(fakeParseResult, "good.timber");
    const state = useWorldStore.getState();
    expect(state.status).toBe("ready");
    expect(state.result).toBe(fakeParseResult);
    expect(state.fileName).toBe("good.timber");
    // error must be null after setReady
    expect(state.error).toBeNull();
  });

  it("setError transitions to error state, stores error, and clears result", () => {
    // First put a result in so we can confirm it is cleared.
    useWorldStore.getState().setReady(fakeParseResult, "good.timber");
    expect(useWorldStore.getState().result).not.toBeNull();

    useWorldStore.getState().setError(fakeError, "broken.timber");
    const state = useWorldStore.getState();
    expect(state.status).toBe("error");
    expect(state.error).toBe(fakeError);
    expect(state.fileName).toBe("broken.timber");
    // result must be null after setError
    expect(state.result).toBeNull();
  });

  it("reset returns store to initial idle state", () => {
    useWorldStore.getState().setReady(fakeParseResult, "good.timber");
    expect(useWorldStore.getState().status).toBe("ready");

    useWorldStore.getState().reset();
    const state = useWorldStore.getState();
    expect(state.status).toBe("idle");
    expect(state.result).toBeNull();
    expect(state.error).toBeNull();
    expect(state.fileName).toBeNull();
  });

  it("result is null after setError (overrides a previous setReady)", () => {
    useWorldStore.getState().setReady(fakeParseResult, "good.timber");
    useWorldStore.getState().setError(fakeError, "broken.timber");
    expect(useWorldStore.getState().result).toBeNull();
  });

  it("error is null after setReady (overrides a previous setError)", () => {
    useWorldStore.getState().setError(fakeError, "broken.timber");
    useWorldStore.getState().setReady(fakeParseResult, "good.timber");
    expect(useWorldStore.getState().error).toBeNull();
  });

  it("error is cleared when setParsing is called", () => {
    useWorldStore.getState().setError(fakeError, "broken.timber");
    useWorldStore.getState().setParsing("new-save.timber");
    expect(useWorldStore.getState().error).toBeNull();
    expect(useWorldStore.getState().status).toBe("parsing");
  });
});
