// @vitest-environment jsdom
import * as React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";

// next-intl mock — provide the share namespace translations inline
vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => {
    const messages: Record<string, string> = {
      "share.dialog.title": "Share your colony",
      "share.dialog.description": "Create a public link to share your colony's state.",
      "share.options.includeSettlementName": "Include settlement name",
      "share.options.includeTimestamps": "Include timestamps",
      "share.options.includePostmortem": "Include postmortem",
      "share.options.postmortemDisabled": "No postmortem available (colony alive)",
      "share.preview.title": "Preview",
      "share.preview.settlementHidden": "(hidden)",
      "share.preview.colonyDay": "Day {day}",
      "share.preview.beavers": "{n} beavers",
      "share.preview.postmortemYes": "Postmortem: Yes",
      "share.preview.postmortemNo": "Postmortem: No",
      "share.preview.size": "~{kb} KB",
      "share.actions.share": "Share",
      "share.actions.cancel": "Cancel",
      "share.actions.copyUrl": "Copy URL",
      "share.actions.copyToken": "Copy token",
      "share.actions.copied": "Copied!",
      "share.actions.openShare": "Open share in new tab",
      "share.actions.done": "Done",
      "share.actions.retry": "Retry",
      "share.actions.uploading": "Uploading…",
      "share.success.title": "Share created",
      "share.success.urlLabel": "Public URL",
      "share.success.tokenLabel": "Delete token",
      "share.success.tokenWarning":
        "Save this token now — it won't be shown again. You'll need it to delete this share.",
      "share.errors.invalid": "Invalid payload (this is a bug, please report)",
      "share.errors.turnstile": "Anti-bot check failed, try again",
      "share.errors.tooLarge": "Payload too large, reduce data shared",
      "share.errors.rateLimit": "Rate limit exceeded, try again in a few minutes",
      "share.errors.server": "Server error, try again",
      "share.errors.network": "Network error, check your connection",
    };

    return (key: string, params?: Record<string, string | number>) => {
      const full = `${ns}.${key}`;
      let val = messages[full] ?? full;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          val = val.replace(`{${k}}`, String(v));
        }
      }
      return val;
    };
  },
}));

// Mock compressSharePayload and derivePayloadForShare so tests don't need real fflate
vi.mock("@/lib/share", () => {
  const MOCK_COMPRESSED = new Uint8Array([0x1f, 0x8b, 0x01, 0x02]); // fake gzip bytes
  return {
    derivePayloadForShare: vi.fn(() => ({
      version: "v1",
      meta: { gameVersion: "0.7.6", colonyDay: 42, mapSize: { w: 32, h: 32 }, population: { adults: 50, children: 10, total: 60 } },
      analysis: { production: [], drought: {} as never, power: {} as never, postmortem: null },
      map: { width: 32, height: 32, heights: [], buildingPoints: [] },
      options: { includeSettlementName: false, includeTimestamps: false, includePostmortem: false },
    })),
    compressSharePayload: vi.fn(() => MOCK_COMPRESSED),
    MAX_PAYLOAD_SIZE_BYTES: 1_048_576,
  };
});

import { ShareDialog } from "./ShareDialog";
import type { ShareDialogProps } from "./ShareDialog";

// ---------------------------------------------------------------------------
// Fixture factories
// ---------------------------------------------------------------------------

function makeWorld(): ShareDialogProps["world"] {
  return {
    GameVersion: "0.7.6",
    Singletons: {} as never,
    Entities: [],
  };
}

function makeProduction(): ShareDialogProps["production"] {
  return {
    goodId: "Log",
    productionPerDay: 10,
    consumptionPerDay: 8,
    netPerDay: 2,
    currentStock: 100,
    daysUntilEmpty: null,
    contributingBuildings: [],
    severity: "ok",
  };
}

function makeDrought(): ShareDialogProps["drought"] {
  return {
    current: {
      cycleDayNumber: 0,
      cycleLength: 10,
      daysRemaining: null,
      isDrought: false,
      isBadtide: false,
    },
    nextDrought: { lengthDays: 8, isDefault: false },
    nextBadtide: { lengthDays: 6, isDefault: true },
  };
}

function makePower(): ShareDialogProps["power"] {
  return {
    networks: [],
    totalOutput: 0,
    totalInput: 0,
    deficit: 0,
    networksInDeficit: 0,
    networksInDeficitUnderDrought: 0,
  };
}

function renderDialog(overrides: Partial<ShareDialogProps> = {}) {
  const props: ShareDialogProps = {
    open: true,
    onOpenChange: vi.fn(),
    world: makeWorld(),
    production: makeProduction(),
    drought: makeDrought(),
    power: makePower(),
    postmortem: null,
    apiBaseUrl: "http://localhost:3001",
    ...overrides,
  };
  return render(<ShareDialog {...props} />);
}

// ---------------------------------------------------------------------------
// Helpers to control NEXT_PUBLIC_TURNSTILE_SITE_KEY
// ---------------------------------------------------------------------------

function setSiteKey(key: string): void {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", key);
}

function clearSiteKey(): void {
  vi.unstubAllEnvs();
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("ShareDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearSiteKey();
    // Remove any leftover turnstile mock from previous tests
    delete (window as { turnstile?: unknown }).turnstile;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearSiteKey();
    delete (window as { turnstile?: unknown }).turnstile;
  });

  // ==========================================================================
  // PATH A: No site key (dev mode — no NEXT_PUBLIC_TURNSTILE_SITE_KEY)
  // ==========================================================================

  describe("without NEXT_PUBLIC_TURNSTILE_SITE_KEY (dev path)", () => {
    it("1. renders with all toggles unchecked by default", () => {
      renderDialog();

      const checkboxes = screen.getAllByRole("checkbox");
      // At minimum two checkboxes always visible (settlement name, timestamps)
      expect(checkboxes.length).toBeGreaterThanOrEqual(2);

      for (const checkbox of checkboxes) {
        if (!(checkbox as HTMLInputElement).disabled) {
          expect(checkbox).not.toBeChecked();
        }
      }

      // The Share button is present and enabled (payload is not too large)
      expect(screen.getByRole("button", { name: /Share/i })).toBeEnabled();
    });

    it("2. includePostmortem checkbox is disabled when postmortem is null", () => {
      renderDialog({ postmortem: null });

      // When postmortem is null, the checkbox for includePostmortem is rendered as disabled
      const checkboxes = screen.getAllByRole("checkbox");
      const postmortemCheckbox = checkboxes.find(
        (cb) => (cb as HTMLInputElement).disabled
      );
      expect(postmortemCheckbox).toBeDefined();
      expect(postmortemCheckbox).toBeDisabled();
    });

    it("3. clicking Share calls fetch with correct method and gzip headers (no Turnstile header)", async () => {
      const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          shareId: "abc12345",
          url: "/s/abc12345",
          expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
          deleteToken: "tok12345",
        }),
      } as Response);

      renderDialog();

      const shareButton = screen.getByRole("button", { name: /Share/i });
      fireEvent.click(shareButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledOnce();
      });

      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("http://localhost:3001/api/share");
      expect(init.method).toBe("POST");

      const headers = init.headers as Record<string, string>;
      expect(headers["Content-Encoding"]).toBe("gzip");
      expect(headers["Content-Type"]).toBe("application/octet-stream");
      // No Turnstile header in dev mode
      expect(headers["X-Turnstile-Token"]).toBeUndefined();

      // Body must be an ArrayBuffer (the component sends compressed.buffer as ArrayBuffer)
      expect(init.body).toBeInstanceOf(ArrayBuffer);
    });

    it("4. after 200 response, shows URL + deleteToken + token warning", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          shareId: "abc12345",
          url: "/s/abc12345",
          expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
          deleteToken: "tok12345",
        }),
      } as Response);

      renderDialog();

      fireEvent.click(screen.getByRole("button", { name: /Share/i }));

      // Wait for success state
      await waitFor(() => {
        expect(screen.getByText(/Share created/i)).toBeInTheDocument();
      });

      // URL input should show the share URL
      const urlInputs = screen.getAllByRole("textbox");
      const urlInput = urlInputs.find((el) =>
        (el as HTMLInputElement).value.includes("abc12345")
      );
      expect(urlInput).toBeDefined();

      // Delete token input
      const tokenInput = urlInputs.find((el) =>
        (el as HTMLInputElement).value === "tok12345"
      );
      expect(tokenInput).toBeDefined();

      // Warning text
      expect(
        screen.getByText(/Save this token now/i)
      ).toBeInTheDocument();
    });

    it("5. Share button is NOT blocked when site key is absent (dev flow unaffected)", () => {
      // No stubEnv call — NEXT_PUBLIC_TURNSTILE_SITE_KEY is not set
      renderDialog();

      const shareButton = screen.getByRole("button", { name: /Share/i });
      // Must be enabled even though no Turnstile token exists
      expect(shareButton).toBeEnabled();
    });
  });

  // ==========================================================================
  // PATH B: With site key — Turnstile widget active
  // ==========================================================================

  describe("with NEXT_PUBLIC_TURNSTILE_SITE_KEY (Turnstile active)", () => {
    const FAKE_SITE_KEY = "0x4AAAAAAA_test_sitekey";
    const FAKE_TOKEN = "cf-turnstile-token-abc123";

    beforeEach(() => {
      setSiteKey(FAKE_SITE_KEY);
    });

    afterEach(() => {
      clearSiteKey();
    });

    it("6. Share button is disabled initially when site key is present (no token yet)", () => {
      // Mock turnstile but don't fire the callback yet
      (window as { turnstile?: unknown }).turnstile = {
        render: vi.fn(() => "widget-id-1"),
        remove: vi.fn(),
        reset: vi.fn(),
      };

      renderDialog();

      const shareButton = screen.getByRole("button", { name: /Share/i });
      expect(shareButton).toBeDisabled();
    });

    it("7. Share button becomes enabled after turnstile.render fires the callback with a token", async () => {
      let capturedCallback: ((token: string) => void) | undefined;

      (window as { turnstile?: unknown }).turnstile = {
        render: vi.fn(
          (_container: HTMLElement, params: { callback: (token: string) => void }) => {
            capturedCallback = params.callback;
            return "widget-id-2";
          }
        ),
        remove: vi.fn(),
        reset: vi.fn(),
      };

      renderDialog();

      // Button starts disabled
      const shareButton = screen.getByRole("button", { name: /Share/i });
      expect(shareButton).toBeDisabled();

      // Simulate Turnstile resolving the challenge
      await act(async () => {
        capturedCallback?.(FAKE_TOKEN);
      });

      // Now the button should be enabled
      expect(shareButton).toBeEnabled();
    });

    it("8. POST fetch includes X-Turnstile-Token header after token is received", async () => {
      let capturedCallback: ((token: string) => void) | undefined;

      (window as { turnstile?: unknown }).turnstile = {
        render: vi.fn(
          (_container: HTMLElement, params: { callback: (token: string) => void }) => {
            capturedCallback = params.callback;
            return "widget-id-3";
          }
        ),
        remove: vi.fn(),
        reset: vi.fn(),
      };

      const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          shareId: "xyz99999",
          url: "/s/xyz99999",
          expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
          deleteToken: "deltoken99",
        }),
      } as Response);

      renderDialog();

      // Simulate Turnstile token arriving
      await act(async () => {
        capturedCallback?.(FAKE_TOKEN);
      });

      // Share button is now enabled — click it
      const shareButton = screen.getByRole("button", { name: /Share/i });
      expect(shareButton).toBeEnabled();
      fireEvent.click(shareButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledOnce();
      });

      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("http://localhost:3001/api/share");
      expect(init.method).toBe("POST");

      const headers = init.headers as Record<string, string>;
      expect(headers["Content-Encoding"]).toBe("gzip");
      expect(headers["Content-Type"]).toBe("application/octet-stream");
      // The critical assertion: Turnstile token is sent as a header
      expect(headers["X-Turnstile-Token"]).toBe(FAKE_TOKEN);
    });

    it("9. Share button returns to disabled when token expires (expired-callback fires)", async () => {
      let capturedCallback: ((token: string) => void) | undefined;
      let capturedExpiredCallback: (() => void) | undefined;

      (window as { turnstile?: unknown }).turnstile = {
        render: vi.fn(
          (
            _container: HTMLElement,
            params: {
              callback: (token: string) => void;
              "expired-callback": () => void;
            }
          ) => {
            capturedCallback = params.callback;
            capturedExpiredCallback = params["expired-callback"];
            return "widget-id-4";
          }
        ),
        remove: vi.fn(),
        reset: vi.fn(),
      };

      renderDialog();

      // Get token
      await act(async () => {
        capturedCallback?.(FAKE_TOKEN);
      });

      const shareButton = screen.getByRole("button", { name: /Share/i });
      expect(shareButton).toBeEnabled();

      // Token expires
      await act(async () => {
        capturedExpiredCallback?.();
      });

      expect(shareButton).toBeDisabled();
    });
  });
});
