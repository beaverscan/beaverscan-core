import { describe, it, expect } from "vitest";
import { strToU8, zipSync } from "fflate";
import { unzipTimber } from "@/lib/timberborn/parser/unzip";
import {
  buildFakeTimberBuffer,
  buildCorruptZip,
  buildEmptyWorldJsonTimber,
} from "../../scripts/build-fake-timber";

describe("unzipTimber", () => {
  it("returns ok:true when world.json sits at the ZIP root", () => {
    const buffer = buildFakeTimberBuffer();
    const result = unzipTimber(buffer);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(typeof result.value.worldJson).toBe("string");
    expect(result.value.worldJson.length).toBeGreaterThan(0);
    expect(result.value.auxiliaries).toEqual({});
  });

  it("returns ok:true when world.json is inside a single directory level", () => {
    // Real .timber files from some game versions pack as "<savename>/world.json".
    const worldJsonBytes = strToU8(
      JSON.stringify({ GameVersion: "1.0.0", Singletons: {}, Entities: [] })
    );
    const buffer = zipSync({ "MySave/world.json": worldJsonBytes });
    const result = unzipTimber(buffer);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.worldJson).toContain("GameVersion");
  });

  it("populates auxiliaries with non-world.json entries", () => {
    const pngBytes = new Uint8Array([137, 80, 78, 71]); // PNG magic
    const buffer = buildFakeTimberBuffer({
      extraEntries: { "Thumbnail.png": pngBytes },
    });
    const result = unzipTimber(buffer);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.auxiliaries["Thumbnail.png"]).toBeDefined();
    expect(result.value.auxiliaries["Thumbnail.png"].length).toBeGreaterThan(0);
    // world.json itself must not appear in auxiliaries
    expect(result.value.auxiliaries["world.json"]).toBeUndefined();
  });

  it("returns corrupt-zip error without throwing for a non-ZIP buffer", () => {
    const corrupt = buildCorruptZip();
    const result = unzipTimber(corrupt);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("corrupt-zip");
    // kind: "corrupt-zip" has a message field — check it is a non-empty string
    if (result.error.kind === "corrupt-zip") {
      expect(typeof result.error.message).toBe("string");
      expect(result.error.message.length).toBeGreaterThan(0);
    }
  });

  it("returns missing-world-json when the ZIP has entries but none is world.json", () => {
    const buffer = zipSync({ "Thumbnail.png": new Uint8Array([1, 2, 3]) });
    const result = unzipTimber(buffer);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("missing-world-json");
    if (result.error.kind === "missing-world-json") {
      expect(result.error.entriesFound).toContain("Thumbnail.png");
    }
  });

  it("returns empty-world-json when world.json entry has 0 bytes", () => {
    const buffer = buildEmptyWorldJsonTimber();
    const result = unzipTimber(buffer);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("empty-world-json");
  });

  it("accepts ArrayBuffer in addition to Uint8Array", () => {
    const uint8 = buildFakeTimberBuffer();
    // reason: uint8.buffer may be SharedArrayBuffer in some environments;
    // copy into a plain ArrayBuffer so the call matches unzipTimber's signature.
    const arrayBuffer = uint8.buffer.slice(
      uint8.byteOffset,
      uint8.byteOffset + uint8.byteLength
    ) as ArrayBuffer;
    const result = unzipTimber(arrayBuffer);

    expect(result.ok).toBe(true);
  });
});
