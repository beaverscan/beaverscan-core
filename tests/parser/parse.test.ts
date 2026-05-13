import { describe, it, expect } from "vitest";
import { parseWorldJson } from "@/lib/timberborn/parser/parse";

describe("parseWorldJson", () => {
  it("returns ok:true for a minimal valid WorldFile JSON string", () => {
    const text = JSON.stringify({
      GameVersion: "1.0.0",
      Singletons: {},
      Entities: [],
    });
    const result = parseWorldJson(text);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.GameVersion).toBe("1.0.0");
    expect(result.value.Singletons).toEqual({});
    expect(result.value.Entities).toEqual([]);
  });

  it("returns invalid-json for a string that is not JSON at all", () => {
    const result = parseWorldJson("not json");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("invalid-json");
    if (result.error.kind === "invalid-json") {
      expect(typeof result.error.message).toBe("string");
      expect(result.error.message.length).toBeGreaterThan(0);
    }
  });

  it("returns not-world-file when the top-level value is a JSON array", () => {
    const result = parseWorldJson("[1, 2, 3]");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("not-world-file");
    if (result.error.kind === "not-world-file") {
      // The reason should explain the mismatch
      expect(result.error.reason.length).toBeGreaterThan(0);
    }
  });

  it("returns not-world-file when GameVersion field is absent", () => {
    const text = JSON.stringify({ Singletons: {}, Entities: [] });
    const result = parseWorldJson(text);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("not-world-file");
    if (result.error.kind === "not-world-file") {
      expect(result.error.reason).toMatch(/GameVersion/i);
    }
  });

  it("returns not-world-file when Singletons is not an object", () => {
    const text = JSON.stringify({
      GameVersion: "1.0.0",
      Singletons: "not-an-object",
      Entities: [],
    });
    const result = parseWorldJson(text);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("not-world-file");
    if (result.error.kind === "not-world-file") {
      expect(result.error.reason).toMatch(/Singletons/i);
    }
  });

  it("returns not-world-file when Singletons is null", () => {
    const text = JSON.stringify({
      GameVersion: "1.0.0",
      Singletons: null,
      Entities: [],
    });
    const result = parseWorldJson(text);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("not-world-file");
  });

  it("returns not-world-file when Entities is not an array", () => {
    const text = JSON.stringify({
      GameVersion: "1.0.0",
      Singletons: {},
      Entities: "not-an-array",
    });
    const result = parseWorldJson(text);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("not-world-file");
    if (result.error.kind === "not-world-file") {
      expect(result.error.reason).toMatch(/Entities/i);
    }
  });

  it("returns not-world-file when the top-level value is JSON null", () => {
    // Exercises the null branch in buildNotWorldFileReason (line ~60 in parse.ts).
    const result = parseWorldJson("null");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("not-world-file");
    if (result.error.kind === "not-world-file") {
      expect(result.error.reason).toContain("null");
    }
  });

  it("returns not-world-file when the top-level value is a JSON primitive string", () => {
    const result = parseWorldJson('"just a string"');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("not-world-file");
    if (result.error.kind === "not-world-file") {
      expect(result.error.reason).toContain("string");
    }
  });
});
