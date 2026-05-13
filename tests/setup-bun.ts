/**
 * Bun test preload: runs before any test file in `bun test`.
 *
 * Purposes:
 * 1. Inject a minimal DOM environment (via happy-dom) so that component tests
 *    that use @testing-library/react don't crash with "document is not defined".
 * 2. Patch vitest's vi.mock to a no-op so that Vitest-only component tests do
 *    NOT contaminate bun's module registry for other test files.
 *
 * Background:
 * - Component tests in tests/components/ use Vitest-specific APIs (vi.mock,
 *   @vitest-environment jsdom). They are designed for `make test` (vitest run).
 * - `bun test` loads ALL test files in the same process. vi.mock at module level
 *   would pollute bun's module cache globally, causing parser/world tests to
 *   receive unexpected mocked modules.
 * - The no-op vi.mock patch prevents runtime-executed mocks from leaking.
 * - Hoisted vi.mock calls (compile-time) are guarded in each test file via
 *   `it.skipIf(!process.env.VITEST)`.
 *
 * See tests/README.md §jsdom-and-bun-compatibility for the full explanation.
 */

// Mark as ESM module so top-level await is valid in TypeScript.
export {};

// Only apply when NOT running under Vitest.
if (!process.env.VITEST) {
  // 1. Inject minimal DOM globals from happy-dom.
  try {
    const { Window } = await import("happy-dom");
    const happyWindow = new Window({ url: "http://localhost" });
    const g = globalThis as Record<string, unknown>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hw = happyWindow as any;
    g.window = happyWindow;
    g.document = hw.document;
    g.navigator = hw.navigator;
    g.HTMLElement = hw.HTMLElement;
    g.Element = hw.Element;
    g.Node = hw.Node;
    g.Event = hw.Event;
    g.MutationObserver = hw.MutationObserver;
    g.getComputedStyle = (el: unknown) => hw.getComputedStyle(el);
    g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(cb, 16);
    g.cancelAnimationFrame = clearTimeout;
  } catch {
    // happy-dom not available — component render tests will fail gracefully.
  }

  // 2. Patch vi.mock to a no-op via bun's mock.module.
  // This prevents any runtime (non-hoisted) vi.mock calls from registering
  // in bun's module cache. Hoisted mocks are prevented by it.skipIf guards.
  try {
    // @ts-expect-error bun:test types are not available in the TypeScript config.
    const { mock } = await import("bun:test");
    const noop = () => {};
    const noopFn = Object.assign(noop, {
      mockReset: noop,
      mockRestore: noop,
      mockClear: noop,
      mockReturnValue: () => noopFn,
      mockImplementation: () => noopFn,
    });
    const vi = {
      mock: noop,
      fn: () => noopFn,
      spyOn: () => noopFn,
      resetAllMocks: noop,
      clearAllMocks: noop,
      restoreAllMocks: noop,
      useFakeTimers: noop,
      useRealTimers: noop,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      waitFor: async (fn: () => any) => fn(),
    };
    // @ts-expect-error bun:test types not in tsconfig
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { describe, test, expect, beforeEach, afterAll, afterEach, beforeAll } = await import("bun:test") as unknown as any;
    mock.module("vitest", () => ({
      vi,
      describe,
      it: test,
      test,
      expect,
      beforeEach,
      afterAll,
      afterEach,
      beforeAll,
    }));
  } catch {
    // bun:test not available — no patch needed.
  }
}
