import { describe, it, expect } from "vitest";
import { gunzipSync } from "fflate";
import type { SharePayloadV1 } from "./types";
import { compressSharePayload } from "./compress";
import { MAX_PAYLOAD_SIZE_BYTES } from "./constants";
import { PayloadTooLargeError } from "./errors";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Builds a minimal but valid SharePayloadV1 for compression tests. */
function makePayload(overrides: Partial<SharePayloadV1> = {}): SharePayloadV1 {
  const base: SharePayloadV1 = {
    version: "v1",
    meta: {
      gameVersion: "0.7.6",
      isDead: false,
      colonyDay: 142,
      mapSize: { w: 16, h: 16 },
      population: { adults: 10, children: 3, total: 13 },
      factionId: "Folktails",
    },
    analysis: {
      production: {
        goodId: "Log",
        productionPerDay: 10,
        consumptionPerDay: 8,
        netPerDay: 2,
        currentStock: 100,
        daysUntilEmpty: null,
        contributingBuildings: [],
        severity: "ok",
      },
      drought: {
        current: {
          cycleDayNumber: 3,
          cycleLength: 20,
          daysRemaining: null,
          isDrought: false,
          isBadtide: false,
        },
        nextDrought: { lengthDays: 8, isDefault: false },
        nextBadtide: { lengthDays: 3, isDefault: true },
      },
      power: {
        networks: [],
        totalOutput: 200,
        totalInput: 150,
        deficit: 0,
        networksInDeficit: 0,
        networksInDeficitUnderDrought: 0,
      },
      postmortem: null,
    },
    map: {
      width: 16,
      height: 16,
      heights: Array.from({ length: 256 }, () => 2),
      buildingPoints: [
        { x: 4, y: 4, z: 2, kind: "house" },
        { x: 5, y: 5, z: 2, kind: "production" },
        { x: 6, y: 3, z: 1, kind: "water" },
        { x: 7, y: 6, z: 2, kind: "power" },
        { x: 8, y: 7, z: 2, kind: "other" },
      ],
    },
    options: {
      includeSettlementName: false,
      includeTimestamps: false,
      includePostmortem: false,
    },
  };

  return { ...base, ...overrides };
}

/**
 * Builds a payload with ~1000 building points for the size test.
 * Uses a 32×32 map so heights length = 1024.
 */
function makeMediumPayload(): SharePayloadV1 {
  const W = 32;
  const H = 32;
  const kinds: SharePayloadV1["map"]["buildingPoints"][number]["kind"][] = [
    "house",
    "production",
    "water",
    "power",
    "other",
  ];
  const buildingPoints = Array.from({ length: 1000 }, (_, i) => ({
    x: i % W,
    y: Math.floor(i / W) % H,
    z: 2,
    kind: kinds[i % 5],
  }));

  return makePayload({
    meta: {
      gameVersion: "0.7.6",
      isDead: false,
      colonyDay: 500,
      mapSize: { w: W, h: H },
      population: { adults: 80, children: 20, total: 100 },
    },
    map: {
      width: W,
      height: H,
      heights: Array.from({ length: W * H }, () => 3),
      buildingPoints,
    },
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("compressSharePayload", () => {
  // Test 1: roundtrip gzip → gunzip → JSON.parse → deepEqual
  it("1. roundtrip: compress then decompress returns original payload", () => {
    const payload = makePayload();
    const compressed = compressSharePayload(payload);

    expect(compressed).toBeInstanceOf(Uint8Array);
    expect(compressed.byteLength).toBeGreaterThan(0);

    const decompressed = gunzipSync(compressed);
    const json = new TextDecoder().decode(decompressed);
    const recovered = JSON.parse(json) as SharePayloadV1;

    expect(recovered).toEqual(payload);
  });

  // Test 2: compressed size < MAX_PAYLOAD_SIZE_BYTES for medium fixture (~1000 buildings)
  it("2. compressed size is under 1 MB for a medium payload with ~1000 buildings", () => {
    const payload = makeMediumPayload();
    const compressed = compressSharePayload(payload);

    expect(compressed.byteLength).toBeLessThan(MAX_PAYLOAD_SIZE_BYTES);
    // Also verify it's a meaningful size (not 0 or trivially small)
    expect(compressed.byteLength).toBeGreaterThan(100);
  });

  // Test 3: absurdly large payload → throws PayloadTooLargeError
  it("3. throws PayloadTooLargeError when compressed payload exceeds MAX_PAYLOAD_SIZE_BYTES", () => {
    // Build a payload whose uncompressed JSON is large enough that even gzip cannot
    // compress it below 1 MB. We use 200K random-ish building points with varying coords.
    const W = 256;
    const H = 256;
    const kinds: SharePayloadV1["map"]["buildingPoints"][number]["kind"][] = [
      "house",
      "production",
      "water",
      "power",
      "other",
    ];

    // 250 000 building points with pseudo-random coords (poor compression ratio).
    // Confirmed via profiling: 100K points compress to ~438KB, 250K to ~1090KB > 1MB limit.
    // reason: gzip achieves ~8:1 on this data; we need enough raw data to exceed the limit.
    const buildingPoints = Array.from({ length: 250_000 }, (_, i) => ({
      x: (i * 7 + 13) % W,
      y: (i * 11 + 17) % H,
      z: (i % 8) + 1,
      kind: kinds[i % 5],
    }));

    const hugePayload = makePayload({
      map: {
        width: W,
        height: H,
        // 256*256 = 65536 heights entries (also contributes to size)
        heights: Array.from({ length: W * H }, (_, i) => (i % 12) + 1),
        buildingPoints,
      },
    });

    expect(() => compressSharePayload(hugePayload)).toThrowError(PayloadTooLargeError);
  });
});
