import { describe, it, expect } from "vitest";
import {
  classifyGameVersion,
  shouldShowVersionBanner,
} from "@/lib/timberborn/parser/version";

describe("classifyGameVersion", () => {
  it("returns unknown status with a non-null warning when raw is undefined", () => {
    const info = classifyGameVersion(undefined);

    expect(info.raw).toBeUndefined();
    expect(info.status).toBe("unknown");
    expect(info.warning).not.toBeNull();
    expect(typeof info.warning).toBe("string");
  });

  it("returns outdated for pre-1.0 v<digits> format", () => {
    const info = classifyGameVersion("v20210917");

    expect(info.raw).toBe("v20210917");
    expect(info.status).toBe("outdated");
    expect(info.warning).not.toBeNull();
  });

  it("returns supported with null warning for 1.0.0", () => {
    const info = classifyGameVersion("1.0.0");

    expect(info.status).toBe("supported");
    expect(info.warning).toBeNull();
  });

  it("returns supported for 1.0.13 (three-part 1.0.x)", () => {
    const info = classifyGameVersion("1.0.13");

    expect(info.status).toBe("supported");
    expect(info.warning).toBeNull();
  });

  it("returns supported for 1.0.13.1 (four-part 1.0.x.y)", () => {
    const info = classifyGameVersion("1.0.13.1");

    expect(info.status).toBe("supported");
    expect(info.warning).toBeNull();
  });

  it("returns supported for 1.0.13.0-1e60728-sw (real 1.0.13.0 build with hash+channel)", () => {
    // Confirmed format from 17 real 1.0 saves: major.minor.patch.build-hash-channel
    const info = classifyGameVersion("1.0.13.0-1e60728-sw");

    expect(info.status).toBe("supported");
    expect(info.warning).toBeNull();
  });

  it("returns supported for 1.0.12.6-e293177-sw (real 1.0.12.6 build with hash+channel)", () => {
    const info = classifyGameVersion("1.0.12.6-e293177-sw");

    expect(info.status).toBe("supported");
    expect(info.warning).toBeNull();
  });

  it("returns supported for 1.0.12.10-abcdef0-dev (four-part with dev channel)", () => {
    const info = classifyGameVersion("1.0.12.10-abcdef0-dev");

    expect(info.status).toBe("supported");
    expect(info.warning).toBeNull();
  });

  it("returns unknown for 1.1.0.0 — V1_0_REGEX requires the literal '1.0.' prefix", () => {
    // 1.1.x does not match /^1\.0\.\d+(?:\.\d+)?$/ and does not match
    // /^v\d+$/ or /^([2-9]|\d{2,})\./ so it falls to the unknown catch-all.
    // This is a documented edge case: Timberborn 1.1 (if it ships) will need
    // an updated regex in version.ts.
    const info = classifyGameVersion("1.1.0.0");

    expect(info.status).toBe("unknown");
    expect(info.warning).not.toBeNull();
  });

  it("returns experimental for major version 2", () => {
    const info = classifyGameVersion("2.0.0");

    expect(info.status).toBe("experimental");
    expect(info.warning).not.toBeNull();
    expect(info.warning).toContain("2.0.0");
  });

  it("returns experimental for two-digit major versions like 10.0.0", () => {
    const info = classifyGameVersion("10.0.0");

    expect(info.status).toBe("experimental");
    expect(info.warning).not.toBeNull();
  });

  it("returns unknown for completely unrecognised garbage strings", () => {
    const info = classifyGameVersion("garbage");

    expect(info.status).toBe("unknown");
    expect(info.warning).not.toBeNull();
  });

  it("returns unknown for an empty string", () => {
    const info = classifyGameVersion("");

    expect(info.status).toBe("unknown");
    expect(info.warning).not.toBeNull();
  });
});

describe("shouldShowVersionBanner", () => {
  it("returns false for supported status", () => {
    const info = classifyGameVersion("1.0.0");
    expect(shouldShowVersionBanner(info)).toBe(false);
  });

  it("returns true for outdated status", () => {
    const info = classifyGameVersion("v20210917");
    expect(shouldShowVersionBanner(info)).toBe(true);
  });

  it("returns true for experimental status", () => {
    const info = classifyGameVersion("2.0.0");
    expect(shouldShowVersionBanner(info)).toBe(true);
  });

  it("returns true for unknown status (undefined raw)", () => {
    const info = classifyGameVersion(undefined);
    expect(shouldShowVersionBanner(info)).toBe(true);
  });

  it("returns true for unknown status (unrecognised string)", () => {
    const info = classifyGameVersion("garbage");
    expect(shouldShowVersionBanner(info)).toBe(true);
  });
});
