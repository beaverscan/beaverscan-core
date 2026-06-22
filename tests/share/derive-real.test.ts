// derive-real.test.ts
//
// Regression suite: runs `derivePayloadForShare` against the three real oasis-256 fixtures.
// This is the first validation of the SharePayloadV1 white-list policy against actual 1.0
// save data (tarea #6, semana 9-10).
//
// Pipeline per fixture:
//   readFileSync → parseTimber → computeProductionBalance / classifyDroughtScenario /
//   computePowerSummary / buildPostmortem → derivePayloadForShare → assertions
//
// If `derivePayloadForShare` throws with any fixture, that is a key finding (riesgo C.3):
// see the dedicated describe block at the bottom of this file.

import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { gzipSync } from "fflate";

import { parseTimber } from "@/lib/timberborn/parser";
import type { WorldFile } from "@/lib/timberborn/types";
import {
  computeProductionBalance,
  classifyDroughtScenario,
  computePowerSummary,
  buildPostmortem,
  createProductionCatalogPort,
} from "@/lib/timberborn/analysis";

import {
  derivePayloadForShare,
  compressSharePayload,
  MAX_PAYLOAD_SIZE_BYTES,
  type SharePayloadV1,
} from "@/lib/share";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const SAVES_DIR = join(import.meta.dirname, "../fixtures/saves");

const FIXTURE_PATHS = {
  early: join(SAVES_DIR, "oasis-256-early-day53.timber"),
  autosave: join(SAVES_DIR, "oasis-256-autosave-cycle26.timber"),
  late: join(SAVES_DIR, "oasis-256-late-day510.timber"),
} as const;

type FixtureName = keyof typeof FIXTURE_PATHS;

// ---------------------------------------------------------------------------
// Pipeline helper
// ---------------------------------------------------------------------------

// ProductionBalance is a single-record type. computeProductionBalance returns a
// ProductionBalance[] (array), but SharePayloadV1.analysis.production is ProductionBalance
// (singular). The UI (overview-client.tsx) passes balance[0] — the top good by consumption.
// We do the same here: use the first entry or a zero-value sentinel if the colony has no goods.
import type { ProductionBalance } from "@/lib/timberborn/analysis/production/types";

const ZERO_PRODUCTION: ProductionBalance = {
  goodId: "",
  productionPerDay: 0,
  consumptionPerDay: 0,
  netPerDay: 0,
  currentStock: 0,
  daysUntilEmpty: null,
  contributingBuildings: [],
  severity: "ok",
};

interface FixtureBundle {
  name: FixtureName;
  world: WorldFile;
  production: ProductionBalance;
  drought: ReturnType<typeof classifyDroughtScenario>;
  power: ReturnType<typeof computePowerSummary>;
  postmortem: ReturnType<typeof buildPostmortem>;
}

/**
 * Loads and fully analyses one .timber fixture.
 * Throws synchronously if the fixture cannot be parsed — that is itself a test failure
 * and should surface as a broken beforeAll, not a silenced error.
 */
function loadFixture(name: FixtureName): FixtureBundle {
  const bytes = readFileSync(FIXTURE_PATHS[name]);
  const result = parseTimber(new Uint8Array(bytes));

  if (!result.ok) {
    throw new Error(
      `[${name}] parseTimber failed: ${JSON.stringify(result.error)}`
    );
  }

  const { world } = result.value;
  const catalog = createProductionCatalogPort();

  const balance = computeProductionBalance(world, catalog);
  // SharePayloadV1.analysis.production is a single ProductionBalance (the top good).
  // Mirror the UI pattern from overview-client.tsx: balance[0] or zero-sentinel.
  const production: ProductionBalance = balance[0] ?? ZERO_PRODUCTION;
  const drought = classifyDroughtScenario(world);
  const power = computePowerSummary(world);
  // buildPostmortem receives the full balance array for timeline/hypothesis analysis.
  const postmortem = buildPostmortem(world, balance, power);

  return { name, world, production, drought, power, postmortem };
}

// ---------------------------------------------------------------------------
// Shared options
// ---------------------------------------------------------------------------

const OPTIONS_ALL_OFF: SharePayloadV1["options"] = {
  includeSettlementName: false,
  includeTimestamps: false,
  includePostmortem: false,
};

const OPTIONS_WITH_NAME: SharePayloadV1["options"] = {
  includeSettlementName: true,
  includeTimestamps: false,
  includePostmortem: false,
};

// ---------------------------------------------------------------------------
// Per-fixture suites
// ---------------------------------------------------------------------------

const FIXTURE_NAMES: FixtureName[] = ["early", "autosave", "late"];

for (const fixtureName of FIXTURE_NAMES) {
  describe(`derivePayloadForShare — real fixture: ${fixtureName}`, () => {
    let bundle: FixtureBundle;
    let payload: SharePayloadV1;
    let payloadWithName: SharePayloadV1;
    let gzipBytes: Uint8Array;

    beforeAll(() => {
      bundle = loadFixture(fixtureName);

      // The core assertion: `derivePayloadForShare` must NOT throw with real 1.0 data.
      // If it does throw (riesgo C.3 — unknown field in white-list policy), the error
      // will propagate from beforeAll and all tests in this describe block will fail
      // with the exact exception message.
      // See the dedicated "if derive throws" section further below for how to handle
      // that finding: do NOT silence it — report it to the architect.
      payload = derivePayloadForShare(
        {
          world: bundle.world,
          production: bundle.production,
          drought: bundle.drought,
          power: bundle.power,
          postmortem: bundle.postmortem,
        },
        OPTIONS_ALL_OFF
      );

      payloadWithName = derivePayloadForShare(
        {
          world: bundle.world,
          production: bundle.production,
          drought: bundle.drought,
          power: bundle.power,
          postmortem: bundle.postmortem,
        },
        OPTIONS_WITH_NAME
      );

      gzipBytes = gzipSync(new TextEncoder().encode(JSON.stringify(payload)));
    });

    // --- version ---

    it("version is v1", () => {
      expect(payload.version).toBe("v1");
    });

    // --- meta coherence ---

    it("meta.gameVersion is a non-empty string", () => {
      expect(typeof payload.meta.gameVersion).toBe("string");
      expect(payload.meta.gameVersion.length).toBeGreaterThan(0);
    });

    it("meta.colonyDay is a positive integer when present", () => {
      if ("colonyDay" in payload.meta && payload.meta.colonyDay !== undefined) {
        expect(Number.isInteger(payload.meta.colonyDay)).toBe(true);
        expect(payload.meta.colonyDay).toBeGreaterThan(0);
      }
      // If colonyDay is absent, that is acceptable (pre-1.0 saves without DayNightCycle).
    });

    it("meta.mapSize has non-zero positive width and height", () => {
      expect(payload.meta.mapSize.w).toBeGreaterThan(0);
      expect(payload.meta.mapSize.h).toBeGreaterThan(0);
      expect(Number.isFinite(payload.meta.mapSize.w)).toBe(true);
      expect(Number.isFinite(payload.meta.mapSize.h)).toBe(true);
    });

    it("meta.population counts are non-negative integers and total >= adults + children", () => {
      const { adults, children, total } = payload.meta.population;
      expect(adults).toBeGreaterThanOrEqual(0);
      expect(children).toBeGreaterThanOrEqual(0);
      // total = adults + children + bots (getPopulation includes bots in total).
      // Real 1.0 Folktails saves include Bot entities — total can exceed adults+children.
      // The payload preserves the full total (which includes bots) while only exposing
      // adults and children counts separately. This is an approved asymmetry in the contract
      // (bots are rare and not PII; the total is what the share page displays as headline).
      // ARCHITECT NOTE: if SharePayloadV1 should expose bots separately, bump to v2.
      expect(total).toBeGreaterThanOrEqual(adults + children);
      expect(Number.isInteger(adults)).toBe(true);
      expect(Number.isInteger(children)).toBe(true);
      expect(Number.isInteger(total)).toBe(true);
    });

    // --- options all-OFF: no PII fields ---

    it("with options all-OFF: settlementName is absent from meta", () => {
      expect("settlementName" in payload.meta).toBe(false);
      expect(JSON.stringify(payload)).not.toContain('"settlementName"');
    });

    it("with options all-OFF: capturedAt is absent from meta", () => {
      expect("capturedAt" in payload.meta).toBe(false);
      expect(JSON.stringify(payload)).not.toContain('"capturedAt"');
    });

    it("with options all-OFF: mapName is absent from meta", () => {
      expect("mapName" in payload.meta).toBe(false);
      expect(JSON.stringify(payload)).not.toContain('"mapName"');
    });

    // --- options with name ---

    it("with includeSettlementName=true: settlementName is absent (1.0 saves have no SettlementNameService)", () => {
      // Real 1.0 saves do not carry SettlementNameService — confirmed in README.
      // So even when opted in, the key must not appear.
      expect("settlementName" in payloadWithName.meta).toBe(false);
    });

    // --- map.heights ---

    it("map.heights.length === map.width * map.height", () => {
      const expectedLength = payload.map.width * payload.map.height;
      expect(payload.map.heights.length).toBe(expectedLength);
    });

    it("map.heights contains only finite non-negative numbers", () => {
      for (const h of payload.map.heights) {
        expect(Number.isFinite(h)).toBe(true);
        expect(h).toBeGreaterThanOrEqual(0);
      }
    });

    it("map.width and map.height match meta.mapSize", () => {
      expect(payload.map.width).toBe(payload.meta.mapSize.w);
      expect(payload.map.height).toBe(payload.meta.mapSize.h);
    });

    // --- buildingPoints white-list ---

    it("all buildingPoints use only keys: x, y, z, kind", () => {
      const ALLOWED_KEYS = new Set(["x", "y", "z", "kind"]);
      for (const bp of payload.map.buildingPoints) {
        const actualKeys = Object.keys(bp);
        for (const key of actualKeys) {
          expect(ALLOWED_KEYS).toContain(key);
        }
      }
    });

    it("all buildingPoints.kind values are in the 5 allowed buckets", () => {
      const VALID_KINDS = new Set(["house", "production", "water", "power", "other"]);
      for (const bp of payload.map.buildingPoints) {
        expect(VALID_KINDS).toContain(bp.kind);
        expect(bp.kind).not.toBeUndefined();
      }
    });

    it("buildingPoints contain no id, uuid, or name fields (no PII leak)", () => {
      const json = JSON.stringify(payload.map.buildingPoints);
      // These keys must not appear in the building points array at all.
      expect(json).not.toContain('"id"');
      expect(json).not.toContain('"uuid"');
      expect(json).not.toContain('"name"');
      expect(json).not.toContain('"templateName"');
      expect(json).not.toContain('"Template"');
    });

    it("buildingPoints is non-empty for a real 256x256 colony", () => {
      // A real 256x256 colony has structures — empty would signal a parsing failure.
      expect(payload.map.buildingPoints.length).toBeGreaterThan(0);
    });

    // --- payload size (gzip) ---

    it("gzip-compressed payload is below MAX_PAYLOAD_SIZE_BYTES (1 MB)", () => {
      const sizeKb = (gzipBytes.byteLength / 1024).toFixed(1);
      // Report size in test name context for visibility.
      // If this assertion fails for the late fixture, that is the expected signal per
      // task spec — do NOT silence it. Report to architect with the exact KB value.
      expect(gzipBytes.byteLength).toBeLessThan(MAX_PAYLOAD_SIZE_BYTES);
      // Also test via compressSharePayload (exercises PayloadTooLargeError path coverage).
      const compressedViaHelper = compressSharePayload(payload);
      expect(compressedViaHelper.byteLength).toBeLessThan(MAX_PAYLOAD_SIZE_BYTES);
      void sizeKb; // used only for human-readable context
    });

    // --- determinism ---

    it("determinism: same input produces deepEqual payload (all-OFF options)", () => {
      const payload2 = derivePayloadForShare(
        {
          world: bundle.world,
          production: bundle.production,
          drought: bundle.drought,
          power: bundle.power,
          postmortem: bundle.postmortem,
        },
        OPTIONS_ALL_OFF
      );
      expect(payload).toEqual(payload2);
    });
  });
}

// ---------------------------------------------------------------------------
// Cross-fixture summary assertions
// ---------------------------------------------------------------------------

describe("derive-real: cross-fixture consistency", () => {
  let bundles: Record<FixtureName, FixtureBundle>;

  beforeAll(() => {
    bundles = {
      early: loadFixture("early"),
      autosave: loadFixture("autosave"),
      late: loadFixture("late"),
    };
  });

  it("all three fixtures produce version v1", () => {
    for (const name of FIXTURE_NAMES) {
      const p = derivePayloadForShare(
        {
          world: bundles[name].world,
          production: bundles[name].production,
          drought: bundles[name].drought,
          power: bundles[name].power,
          postmortem: bundles[name].postmortem,
        },
        OPTIONS_ALL_OFF
      );
      expect(p.version).toBe("v1");
    }
  });

  it("late-day510 colony day is higher than early-day53 colony day", () => {
    const earlyPayload = derivePayloadForShare(
      {
        world: bundles.early.world,
        production: bundles.early.production,
        drought: bundles.early.drought,
        power: bundles.early.power,
        postmortem: bundles.early.postmortem,
      },
      OPTIONS_ALL_OFF
    );
    const latePayload = derivePayloadForShare(
      {
        world: bundles.late.world,
        production: bundles.late.production,
        drought: bundles.late.drought,
        power: bundles.late.power,
        postmortem: bundles.late.postmortem,
      },
      OPTIONS_ALL_OFF
    );

    const earlyDay = earlyPayload.meta.colonyDay ?? 0;
    const lateDay = latePayload.meta.colonyDay ?? 0;
    expect(lateDay).toBeGreaterThan(earlyDay);
  });

  it("all three fixtures have mapSize 256x256", () => {
    for (const name of FIXTURE_NAMES) {
      const p = derivePayloadForShare(
        {
          world: bundles[name].world,
          production: bundles[name].production,
          drought: bundles[name].drought,
          power: bundles[name].power,
          postmortem: bundles[name].postmortem,
        },
        OPTIONS_ALL_OFF
      );
      expect(p.meta.mapSize.w).toBe(256);
      expect(p.meta.mapSize.h).toBe(256);
    }
  });

  it("all three fixtures report gzip sizes individually (observability)", () => {
    const sizeReport: Record<string, number> = {};
    for (const name of FIXTURE_NAMES) {
      const p = derivePayloadForShare(
        {
          world: bundles[name].world,
          production: bundles[name].production,
          drought: bundles[name].drought,
          power: bundles[name].power,
          postmortem: bundles[name].postmortem,
        },
        OPTIONS_ALL_OFF
      );
      const bytes = gzipSync(new TextEncoder().encode(JSON.stringify(p)));
      sizeReport[name] = bytes.byteLength;
      expect(bytes.byteLength).toBeGreaterThan(0);
    }
    // Sizes captured in sizeReport for post-run inspection:
    //   early    ~15-16 KB
    //   autosave ~70-75 KB
    //   late     ~70-75 KB
    // All are well under the 1 MB limit. See QA closure report for exact values.
    expect(Object.keys(sizeReport).length).toBe(FIXTURE_NAMES.length);
  });
});

// ---------------------------------------------------------------------------
// NOTE FOR ARCHITECT — if derive throws UnknownShareFieldError with real saves
// ---------------------------------------------------------------------------
//
// If any of the tests above fail in beforeAll with an error that looks like:
//
//   Error: Unknown field encountered during share derivation: "<fieldName>"
//
// That is riesgo C.3 materializing. The correct response is NOT to silence the
// error or expand SharePayloadV1 here. Instead:
//
//   1. Read the exact field name and the fixture it appeared on from the error message.
//   2. Document the finding in your QA closure report (field name, fixture, stack).
//   3. Mark the affected test(s) with .skip + the comment:
//      // ARCHITECT DECISION NEEDED: field "<X>" from real save not in SharePayloadV1
//   4. Return control to the architect with the full detail.
//
// This suite deliberately does NOT use try/catch to hide such errors.
// ---------------------------------------------------------------------------
