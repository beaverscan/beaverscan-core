import type { WorldFile } from "../types";
import { unzipTimber } from "./unzip";
import { parseWorldJson } from "./parse";
import { classifyGameVersion } from "./version";

// Re-export everything so callers only need one import path.
export { unzipTimber } from "./unzip";
export type { UnzipError, UnzipResult } from "./unzip";

export { parseWorldJson } from "./parse";
export type { ParseError } from "./parse";

export { classifyGameVersion, shouldShowVersionBanner } from "./version";
export type { VersionStatus, VersionInfo } from "./version";

export type { WorldFile } from "../types";

import type { UnzipError } from "./unzip";
import type { ParseError } from "./parse";
import type { VersionInfo } from "./version";

// All error variants the pipeline can emit. The discriminant "kind" is unique
// across both constituent types, so callers can switch on kind exhaustively.
export type TimberError = UnzipError | ParseError;

export interface ParseResult {
  world: WorldFile;
  version: VersionInfo;
  // Non-fatal notices collected during parsing (e.g. version mismatch).
  warnings: string[];
  // Non-world.json entries from the ZIP (e.g. Thumbnail.png).
  auxiliaries: Record<string, Uint8Array>;
}

// Main public API. Accepts a raw .timber file buffer from the browser FileReader
// or from a Node.js fs.readFile call in tests.
//
// Pipeline: unzip → parseWorldJson → classifyGameVersion
// Errors are always returned as discriminated unions — never thrown.
export function parseTimber(
  buffer: Uint8Array | ArrayBuffer
): { ok: true; value: ParseResult } | { ok: false; error: TimberError } {
  const unzipResult = unzipTimber(buffer);
  if (!unzipResult.ok) {
    return { ok: false, error: unzipResult.error };
  }

  const { worldJson, auxiliaries } = unzipResult.value;

  const parseResult = parseWorldJson(worldJson);
  if (!parseResult.ok) {
    return { ok: false, error: parseResult.error };
  }

  const world = parseResult.value;
  const version = classifyGameVersion(world.GameVersion);

  const warnings: string[] = [];
  if (version.warning !== null) {
    warnings.push(version.warning);
  }

  return {
    ok: true,
    value: { world, version, warnings, auxiliaries },
  };
}
