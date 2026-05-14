import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { parseTimber } from "@/lib/timberborn/parser";
import {
  buildFakeTimberBuffer,
  buildCorruptZip,
  buildFakeWorldJsonText,
} from "../../scripts/build-fake-timber";
import { zipSync, strToU8 } from "fflate";

describe("parseTimber (orchestrator)", () => {
  it("returns ok:true with correct world data for a minimal happy-path save", () => {
    const buffer = buildFakeTimberBuffer({
      gameVersion: "1.0.13.1",
      mapSize: { X: 4, Y: 4 },
      entities: [
        {
          Id: "aaaaaaaa-0000-0000-0000-000000000001",
          Template: "LumberjackFlag",
          Components: {},
        },
      ],
      singletons: {
        DayNightCycle: { DayNumber: 5, DayProgress: 0.25 },
      },
    });

    const result = parseTimber(buffer);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.world.GameVersion).toBe("1.0.13.1");
    expect(result.value.world.Entities).toHaveLength(1);
    expect(result.value.warnings).toEqual([]);
    expect(result.value.version.status).toBe("supported");
  });

  it("returns ok:true with a warning entry when GameVersion is outdated (pre-1.0)", () => {
    const buffer = buildFakeTimberBuffer({ gameVersion: "v20210917" });
    const result = parseTimber(buffer);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.version.status).toBe("outdated");
    expect(result.value.warnings).toHaveLength(1);
    expect(result.value.warnings[0]).toMatch(/[Pp]re-1\.0/);
  });

  it("returns ok:true with a warning entry when GameVersion is experimental (major>1)", () => {
    const buffer = buildFakeTimberBuffer({ gameVersion: "2.0.0" });
    const result = parseTimber(buffer);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.version.status).toBe("experimental");
    expect(result.value.warnings).toHaveLength(1);
    expect(result.value.warnings[0]).toContain("2.0.0");
  });

  it("returns not-world-file (not a version error) when GameVersion is missing — parse.ts rejects before version.ts runs", () => {
    // GameVersion is required by isWorldFile; the parse step rejects first.
    // This verifies that version classification is never reached for structurally invalid files.
    const text = JSON.stringify({ Singletons: {}, Entities: [] });
    const buffer = zipSync({ "world.json": strToU8(text) });
    const result = parseTimber(buffer);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("not-world-file");
  });

  it("returns corrupt-zip error for a non-ZIP buffer", () => {
    const buffer = buildCorruptZip();
    const result = parseTimber(buffer);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("corrupt-zip");
  });

  it("returns invalid-json error when world.json content is not valid JSON", () => {
    const text = "this is not json {{{";
    const buffer = zipSync({ "world.json": strToU8(text) });
    const result = parseTimber(buffer);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("invalid-json");
  });

  it("is deterministic: same input produces identical output on repeated calls", () => {
    const buffer = buildFakeTimberBuffer({ gameVersion: "1.0.0" });
    const first = parseTimber(buffer);
    const second = parseTimber(buffer);

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.value.world.GameVersion).toBe(second.value.world.GameVersion);
    expect(first.value.version.status).toBe(second.value.version.status);
    expect(first.value.warnings).toEqual(second.value.warnings);
  });
});

// ---------------------------------------------------------------------------
// Real fixture tests — skipped when fixtures not present
// ---------------------------------------------------------------------------

const FIXTURE_LATE = join(
  import.meta.dirname,
  "../fixtures/saves/oasis-256-late-day510.timber"
);
const FIXTURE_EARLY = join(
  import.meta.dirname,
  "../fixtures/saves/oasis-256-early-day53.timber"
);
const FIXTURE_AUTOSAVE = join(
  import.meta.dirname,
  "../fixtures/saves/oasis-256-autosave-cycle26.timber"
);

describe("parseTimber (real fixtures)", () => {
  const fixtureAvailable = existsSync(FIXTURE_LATE);

  if (!fixtureAvailable) {
    it.skip(
      "oasis-256-late-day510.timber not found — add anonymized fixture to enable these tests",
      () => {}
    );
    return;
  }

  it("oasis-256-late-day510 — parses without error and version is supported", () => {
    const buf = new Uint8Array(readFileSync(FIXTURE_LATE));
    const result = parseTimber(buf);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // GameVersion from this fixture is 1.0.13.0-1e60728-sw
    expect(result.value.version.status).toBe("supported");
    expect(result.value.warnings).toHaveLength(0);
  });

  it("oasis-256-late-day510 — world.Timestamp is the anonymized constant", () => {
    const buf = new Uint8Array(readFileSync(FIXTURE_LATE));
    const result = parseTimber(buf);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The anonymizer replaces the real wall-clock timestamp with this constant.
    // If the world type exposes Timestamp, verify it; otherwise just check the raw parse succeeded.
    const world = result.value.world as unknown as Record<string, unknown>;
    if ("Timestamp" in world) {
      expect(world["Timestamp"]).toBe("2026-01-01 00:00:00");
    }
  });

  it("oasis-256-late-day510 — MapSize is 256x256", () => {
    const buf = new Uint8Array(readFileSync(FIXTURE_LATE));
    const result = parseTimber(buf);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const mapSize = result.value.world.Singletons.MapSize;
    expect(mapSize).toBeDefined();
    expect(mapSize?.Size.X).toBe(256);
    expect(mapSize?.Size.Y).toBe(256);
  });

  it("oasis-256-late-day510 — Entities array is non-empty", () => {
    const buf = new Uint8Array(readFileSync(FIXTURE_LATE));
    const result = parseTimber(buf);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.world.Entities.length).toBeGreaterThan(0);
  });

  it("oasis-256-late-day510 — GameCycleService reports Cycle 26", () => {
    const buf = new Uint8Array(readFileSync(FIXTURE_LATE));
    const result = parseTimber(buf);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const gcs = result.value.world.Singletons.GameCycleService;
    expect(gcs).toBeDefined();
    expect(gcs?.Cycle).toBe(26);
  });

  it("oasis-256-early-day53 — parses without error and has DayNumber 53", () => {
    if (!existsSync(FIXTURE_EARLY)) return;
    const buf = new Uint8Array(readFileSync(FIXTURE_EARLY));
    const result = parseTimber(buf);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.version.status).toBe("supported");
    const dnc = result.value.world.Singletons.DayNightCycle;
    expect(dnc?.DayNumber).toBe(53);
  });

  it("late and autosave fixtures are deterministic with each other on GameVersion", () => {
    if (!existsSync(FIXTURE_AUTOSAVE)) return;
    const bufLate = new Uint8Array(readFileSync(FIXTURE_LATE));
    const bufAuto = new Uint8Array(readFileSync(FIXTURE_AUTOSAVE));

    const late = parseTimber(bufLate);
    const auto = parseTimber(bufAuto);

    expect(late.ok).toBe(true);
    expect(auto.ok).toBe(true);
    if (!late.ok || !auto.ok) return;
    // Both are from the same game session and version
    expect(late.value.world.GameVersion).toBe(auto.value.world.GameVersion);
    expect(late.value.version.status).toBe(auto.value.version.status);
  });
});
