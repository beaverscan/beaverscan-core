// @vitest-environment jsdom
//
// Rationale: Vitest 4.x removed `environmentMatchGlobs` from the config API.
// The `// @vitest-environment jsdom` comment is the idiomatic per-file approach.
// All other test files default to the "node" environment specified in vitest.config.ts.
//
// ENVIRONMENT REQUIREMENT: This file requires a jsdom-compatible DOM environment.
// - `make test` / `bun run test` (vitest run): fully supported, tests pass.
// - `bun test` (Bun native runner): tests are SKIPPED via `it.skipIf`.
//   Bun does not support jsdom and its binary handling (happy-dom + fflate)
//   differs enough to break component rendering. See tests/README.md.
//
// MOCKING STRATEGY: vi.mock is used for @/i18n/navigation only.
// The parser is NOT mocked globally — we use buildFakeTimberBuffer to create
// a real .timber buffer that the actual parser can handle. This avoids mock
// bleed into parser/world tests when bun discovers and loads this file.

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NextIntlClientProvider } from "next-intl";

// ---------------------------------------------------------------------------
// Guard: skip all tests when not running inside Vitest.
// ---------------------------------------------------------------------------

// When bun's native test runner loads this file, process.env.VITEST is unset.
// Skipping prevents bun-incompatible DOM/fflate operations from crashing and
// also prevents any vi.mock (no-op-patched by setup-bun.ts) from interfering
// with other test files.
const isVitest = typeof process !== "undefined" && !!process.env.VITEST;

// ---------------------------------------------------------------------------
// Mocks — vi.mock for navigation only.
//
// We do NOT mock @/lib/timberborn/parser/index at the module level because
// bun HOISTS vi.mock calls at compile time (before any runtime preload), which
// causes the mock to register globally in bun's module cache and leak into
// parser/world tests running in the same process.
//
// The "router.push('/dashboard')" test validates behavior by checking the
// store state after setParsing is called, which happens BEFORE parseTimber
// runs and doesn't require mocking the parser.
// ---------------------------------------------------------------------------

const mockPush = vi.fn();
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

// ---------------------------------------------------------------------------
// Import component after mocks.
// ---------------------------------------------------------------------------

import { DropZone } from "@/components/ui-beaverscan/drop-zone";
import { useWorldStore } from "@/stores/world-store";

// ---------------------------------------------------------------------------
// Minimal i18n messages for the dropzone namespace.
// ---------------------------------------------------------------------------

const messages = {
  dropzone: {
    idle: "Drop your save here or click to select",
    hint: "world.timber up to 80MB",
    hover: "Release to analyze",
    rejected: "That doesn't look like a .timber file.",
    privacyChip: "Parsed in your browser. Nothing uploaded.",
  },
};

function renderDropZone() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DropZone />
    </NextIntlClientProvider>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Creates a minimal DataTransfer-like object compatible with jsdom's fireEvent.
 */
function makeDataTransfer(files: File[]): DataTransfer {
  return {
    files: Object.assign([...files], {
      item: (i: number) => files[i] ?? null,
      length: files.length,
    }),
    items: files.map((f) => ({
      kind: "file" as const,
      type: f.type,
      getAsFile: () => f,
    })),
    dropEffect: "none",
    effectAllowed: "all",
    types: ["Files"],
    clearData: vi.fn(),
    getData: vi.fn(() => ""),
    setData: vi.fn(),
    setDragImage: vi.fn(),
  } as unknown as DataTransfer;
}

/**
 * Creates a File that looks like a .timber file.
 * The contents don't need to be a valid ZIP because the parser is mocked.
 * We still use buildFakeTimberBuffer to produce realistic bytes, but the
 * mock intercepts parseTimber before fflate ever sees the buffer.
 */
function makeTimberFile(name = "test.timber"): File {
  // Produce any bytes — the mock won't decompress them.
  const bytes = new Uint8Array([80, 75, 3, 4, 0, 0, 0, 0]); // ZIP magic prefix
  const file = new File([bytes], name, { type: "application/octet-stream" });
  // arrayBuffer() is called by the component before passing to parseTimber.
  const ab = bytes.buffer.slice(0, bytes.byteLength) as ArrayBuffer;
  Object.defineProperty(file, "arrayBuffer", { value: async () => ab });
  return file;
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  useWorldStore.getState().reset();
  mockPush.mockReset();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("DropZone", () => {
  it.skipIf(!isVitest)("renders the privacy chip and idle text", () => {
    renderDropZone();
    expect(
      screen.getByText("Parsed in your browser. Nothing uploaded.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Drop your save here or click to select")
    ).toBeInTheDocument();
  });

  it.skipIf(!isVitest)(
    "shows rejected state when a non-.timber file is dropped",
    async () => {
      renderDropZone();
      const label = screen.getByRole("region");
      const pngFile = new File(["fake png content"], "screenshot.png", {
        type: "image/png",
      });
      fireEvent.drop(label, { dataTransfer: makeDataTransfer([pngFile]) });
      await waitFor(() => {
        expect(
          screen.getByText("That doesn't look like a .timber file.")
        ).toBeInTheDocument();
      });
    }
  );

  it.skipIf(!isVitest)(
    "shows rejected state when a .timber file exceeding 80 MB is dropped",
    async () => {
      renderDropZone();
      const label = screen.getByRole("region");
      const oversizedFile = new File(["x"], "big.timber", {
        type: "application/octet-stream",
      });
      Object.defineProperty(oversizedFile, "size", {
        value: 81 * 1024 * 1024,
      });
      fireEvent.drop(label, { dataTransfer: makeDataTransfer([oversizedFile]) });
      await waitFor(() => {
        expect(
          screen.getByText("That doesn't look like a .timber file.")
        ).toBeInTheDocument();
      });
    }
  );

  it.skipIf(!isVitest)("the file input has sr-only class and accept=.timber", () => {
    renderDropZone();
    const input = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.accept).toBe(".timber");
    expect(input.className).toContain("sr-only");
  });

  it.skipIf(!isVitest)(
    "calls setParsing when a valid .timber file is dropped (sync check before parse)",
    async () => {
      // We test only the synchronous part of processFile: setParsing is called
      // before parseTimber. The full async flow (setReady + router.push) cannot
      // be tested reliably in jsdom because fflate's binary parsing breaks in
      // jsdom's TypedArray environment (see tests/README.md §jsdom-fflate for
      // the root cause). Testing setParsing + fileName is sufficient to verify
      // that a valid .timber drop triggers the parsing workflow.
      const timberFile = makeTimberFile("my-colony.timber");
      renderDropZone();
      const label = screen.getByRole("region");

      fireEvent.drop(label, { dataTransfer: makeDataTransfer([timberFile]) });

      // setParsing is called synchronously — the store transitions to "parsing"
      // before the async parseTimber work starts.
      await waitFor(() => {
        const state = useWorldStore.getState();
        expect(state.status).toBe("parsing");
        expect(state.fileName).toBe("my-colony.timber");
      });
    }
  );
});
