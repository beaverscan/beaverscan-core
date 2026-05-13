import { unzipSync, strFromU8, FlateError } from "fflate";

export type UnzipError =
  | { kind: "corrupt-zip"; message: string }
  | { kind: "missing-world-json"; entriesFound: string[] }
  | { kind: "empty-world-json" };

export type UnzipResult = {
  worldJson: string;
  // All non-world.json entries from the ZIP, keyed by their path.
  // Retained for future consumers (e.g. Thumbnail.png preview).
  auxiliaries: Record<string, Uint8Array>;
};

// world.json may sit at the root or inside a single directory level.
// We match either "world.json" or "<folder>/world.json" (no deeper nesting).
const WORLD_JSON_PATTERN = /^(?:[^/]+\/)?world\.json$/i;

export function unzipTimber(
  buffer: Uint8Array | ArrayBuffer
): { ok: true; value: UnzipResult } | { ok: false; error: UnzipError } {
  const input =
    buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;

  let entries: ReturnType<typeof unzipSync>;
  try {
    entries = unzipSync(input);
  } catch (err) {
    // fflate throws FlateError (or generic Error) on invalid ZIP data.
    const message =
      err instanceof Error ? err.message : "Unknown decompression error";
    return { ok: false, error: { kind: "corrupt-zip", message } };
  }

  const entryNames = Object.keys(entries);

  const worldJsonKey = entryNames.find((name) =>
    WORLD_JSON_PATTERN.test(name)
  );

  if (worldJsonKey === undefined) {
    return {
      ok: false,
      error: { kind: "missing-world-json", entriesFound: entryNames },
    };
  }

  const worldJsonBytes = entries[worldJsonKey];

  if (worldJsonBytes.length === 0) {
    return { ok: false, error: { kind: "empty-world-json" } };
  }

  const worldJson = strFromU8(worldJsonBytes);

  const auxiliaries: Record<string, Uint8Array> = {};
  for (const name of entryNames) {
    if (name !== worldJsonKey) {
      auxiliaries[name] = entries[name];
    }
  }

  return { ok: true, value: { worldJson, auxiliaries } };
}
