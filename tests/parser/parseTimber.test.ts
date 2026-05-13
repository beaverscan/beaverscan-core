import { describe, it, expect } from "vitest";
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
          TemplateName: "LumberjackFlag",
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
