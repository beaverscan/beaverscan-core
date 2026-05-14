/**
 * anonymize-save.ts
 *
 * Strips personally identifiable information from a Timberborn .timber save file.
 * A .timber file is a ZIP archive containing: world.json, save_metadata.json,
 * save_thumbnail.jpg, version.txt.
 *
 * Confirmed against real 1.0.x saves (Timberborn 1.0.12.6 / 1.0.13.0).
 *
 * Usage:
 *   bun run scripts/anonymize-save.ts <input.timber> <output.timber> [flags]
 *
 * Optional flags:
 *   --scrub-beaver-names    Replace every beaver EntityName with "Beaver" and
 *                           clear Singletons.BeaverNameService.Names to [].
 *   --scrub-behavior-logs   Replace every BehaviorManager.TimestampedBehaviorLog
 *                           with []. The log entries (e.g. "WanderRootBehavior 53.75")
 *                           are relative day-progress numbers, not wall-clock, so they
 *                           are generally not PII — but this flag is available for the
 *                           paranoid case.
 *
 * DEFAULT rules (always active):
 *   - world.json top-level "Timestamp": replaced with "2026-01-01 00:00:00".
 *   - save_metadata.json "Timestamp": replaced with "01/01/2026 00:00:00".
 *
 * NOT touched by default (documented reasoning):
 *   - version.txt: game version string, not PII.
 *   - save_thumbnail.jpg: screenshot of the colony, retained for fixture realism
 *     (no faces, no text with real names in vanilla maps).
 *   - world.GameVersion: version identifier, not PII.
 *   - Singletons.MapNameService.Name: name of the official map ("Oasis"), not PII.
 *   - Singletons.FactionService.Id: faction ("Folktails"), not PII.
 *   - Singletons.GameCycleService, DayNightCycle, MapSize: game state, not PII.
 *   - Entity TemplateName / BeaverNameService.Names: game-generated pool names,
 *     not PII by default (unless --scrub-beaver-names is passed).
 *   - BehaviorManager.TimestampedBehaviorLog: relative day-progress counters,
 *     not wall-clock, not PII by default (unless --scrub-behavior-logs).
 *   - No filesystem paths, Steam IDs, Discord IDs found in vanilla 1.0 saves.
 *   - SettlementNameService does NOT exist in 1.0 saves (deprecated rule removed).
 *
 * Exit codes:
 *   0 — success
 *   1 — I/O error (file not found, unreadable, unwritable)
 *   2 — unexpected structure (not a ZIP, missing world.json, invalid JSON)
 */

import { unzipSync, zipSync, type Unzipped } from "fflate";
import { readFileSync, writeFileSync } from "fs";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonObject | JsonArray;
interface JsonObject {
  [key: string]: JsonValue;
}
type JsonArray = JsonValue[];

interface Options {
  scrubBeaverNames: boolean;
  scrubBehaviorLogs: boolean;
}

interface RuleCounts {
  worldTimestamp: number;
  metaTimestamp: number;
  beaverEntityNames: number;
  beaverNamePool: number;
  behaviorLogs: number;
}

// ---------------------------------------------------------------------------
// world.json walker
// ---------------------------------------------------------------------------

/**
 * Walk world.json and apply anonymization rules in a single pass.
 *
 * Rules applied at the correct structural positions:
 *
 * 1. world.Timestamp (top-level string): -> "2026-01-01 00:00:00"
 *    Path: root key "Timestamp", parent is "" (top-level).
 *
 * 2. [--scrub-beaver-names] Singletons.BeaverNameService.Names -> []
 *    Path: Singletons.BeaverNameService.Names
 *
 * 3. [--scrub-beaver-names] Per beaver entity: Components.NamedEntity.EntityName -> "Beaver"
 *    Matched by: key === "EntityName", parent ends with "Components.NamedEntity"
 *
 * 4. [--scrub-behavior-logs] Per beaver entity:
 *    Components.BehaviorManager.TimestampedBehaviorLog -> []
 *    Matched by: key === "TimestampedBehaviorLog", parent ends with "Components.BehaviorManager"
 */
function walkWorld(
  node: JsonValue,
  path: string,
  opts: Options,
  counts: RuleCounts
): JsonValue {
  if (node === null || typeof node !== "object") {
    return node;
  }

  if (Array.isArray(node)) {
    return (node as JsonArray).map((item, idx) =>
      walkWorld(item, `${path}[${idx}]`, opts, counts)
    );
  }

  const obj = node as JsonObject;
  const result: JsonObject = {};

  for (const key of Object.keys(obj)) {
    const value = obj[key];
    const fullPath = path ? `${path}.${key}` : key;

    // Rule 1: top-level world.Timestamp
    if (key === "Timestamp" && path === "" && typeof value === "string") {
      counts.worldTimestamp++;
      result[key] = "2026-01-01 00:00:00";
      continue;
    }

    // Rule 2: BeaverNameService.Names pool
    if (
      opts.scrubBeaverNames &&
      key === "Names" &&
      path === "Singletons.BeaverNameService" &&
      Array.isArray(value)
    ) {
      counts.beaverNamePool++;
      result[key] = [];
      continue;
    }

    // Rule 3: per-beaver EntityName
    if (
      opts.scrubBeaverNames &&
      key === "EntityName" &&
      path.endsWith("Components.NamedEntity") &&
      typeof value === "string"
    ) {
      counts.beaverEntityNames++;
      result[key] = "Beaver";
      continue;
    }

    // Rule 4: per-beaver behavior log
    if (
      opts.scrubBehaviorLogs &&
      key === "TimestampedBehaviorLog" &&
      path.endsWith("Components.BehaviorManager") &&
      Array.isArray(value)
    ) {
      counts.behaviorLogs++;
      result[key] = [];
      continue;
    }

    result[key] = walkWorld(value, fullPath, opts, counts);
  }

  return result;
}

// ---------------------------------------------------------------------------
// save_metadata.json handler
// ---------------------------------------------------------------------------

/**
 * Anonymize save_metadata.json bytes.
 * The only PII field is "Timestamp" (wall-clock string, e.g. "03/27/2026 19:46:06").
 * Returns modified bytes and whether a change was made.
 */
function anonymizeMetadata(
  bytes: Uint8Array,
  counts: RuleCounts
): Uint8Array {
  let meta: JsonObject;
  try {
    meta = JSON.parse(new TextDecoder().decode(bytes)) as JsonObject;
  } catch {
    // Cannot parse — return unchanged, main will still succeed
    console.warn("[anonymize-save] WARNING: save_metadata.json is not valid JSON — left unchanged.");
    return bytes;
  }

  if ("Timestamp" in meta && typeof meta["Timestamp"] === "string") {
    meta["Timestamp"] = "01/01/2026 00:00:00";
    counts.metaTimestamp++;
  }

  return new TextEncoder().encode(JSON.stringify(meta));
}

// ---------------------------------------------------------------------------
// CLI entry point
// ---------------------------------------------------------------------------

function printUsage(): void {
  console.log(
    "Usage: bun run scripts/anonymize-save.ts <input.timber> <output.timber> [--scrub-beaver-names] [--scrub-behavior-logs]"
  );
  console.log("");
  console.log("  Strips PII from a Timberborn 1.0 .timber save file.");
  console.log("");
  console.log("  DEFAULT (always active):");
  console.log("    world.json top-level Timestamp  ->  \"2026-01-01 00:00:00\"");
  console.log("    save_metadata.json Timestamp    ->  \"01/01/2026 00:00:00\"");
  console.log("");
  console.log("  OPTIONAL flags:");
  console.log("    --scrub-beaver-names   Replace beaver EntityName values with \"Beaver\";");
  console.log("                           clear BeaverNameService.Names pool to [].");
  console.log("    --scrub-behavior-logs  Replace TimestampedBehaviorLog arrays with [].");
  console.log("                           (Log entries are relative day-progress, not wall-clock,");
  console.log("                            so this is rarely needed but available for the paranoid case.)");
  console.log("");
  console.log("Exit codes: 0 = ok, 1 = I/O error, 2 = unexpected structure.");
}

function main(): void {
  const rawArgs = process.argv.slice(2);

  const flags = rawArgs.filter((a) => a.startsWith("--"));
  const positional = rawArgs.filter((a) => !a.startsWith("--"));

  if (positional.length !== 2) {
    printUsage();
    process.exit(positional.length === 0 ? 0 : 1);
  }

  const opts: Options = {
    scrubBeaverNames: flags.includes("--scrub-beaver-names"),
    scrubBehaviorLogs: flags.includes("--scrub-behavior-logs"),
  };

  const [inputPath, outputPath] = positional;

  // --- Read input ---
  let inputBytes: Uint8Array;
  try {
    const buf = readFileSync(inputPath);
    inputBytes = new Uint8Array(buf);
  } catch (err) {
    console.error(`[anonymize-save] ERROR: Cannot read input file: ${inputPath}`);
    if (err instanceof Error) console.error(`  ${err.message}`);
    process.exit(1);
  }

  console.log(`[anonymize-save] Input:  ${inputPath} (${inputBytes.length.toLocaleString()} bytes)`);
  if (opts.scrubBeaverNames) console.log("[anonymize-save] Flag:   --scrub-beaver-names active");
  if (opts.scrubBehaviorLogs) console.log("[anonymize-save] Flag:   --scrub-behavior-logs active");

  // --- Decompress ZIP ---
  let unzipped: Unzipped;
  try {
    unzipped = unzipSync(inputBytes);
  } catch (err) {
    console.error("[anonymize-save] ERROR: Failed to unzip. File may not be a valid .timber archive.");
    if (err instanceof Error) console.error(`  ${err.message}`);
    process.exit(2);
  }

  // --- Locate world.json ---
  const worldJsonKey = Object.keys(unzipped).find(
    (k) => k === "world.json" || k.endsWith("/world.json")
  );
  if (worldJsonKey === undefined) {
    console.error(
      "[anonymize-save] ERROR: No world.json found in archive. Entries: " +
        Object.keys(unzipped).join(", ")
    );
    process.exit(2);
  }

  // --- Parse world.json ---
  let worldData: JsonValue;
  const worldBytes = unzipped[worldJsonKey];
  const worldText = new TextDecoder().decode(worldBytes);

  try {
    worldData = JSON.parse(worldText) as JsonValue;
  } catch (err) {
    console.error("[anonymize-save] ERROR: world.json is not valid JSON.");
    if (err instanceof Error) console.error(`  ${err.message}`);
    process.exit(2);
  }

  // --- Apply rules ---
  const counts: RuleCounts = {
    worldTimestamp: 0,
    metaTimestamp: 0,
    beaverEntityNames: 0,
    beaverNamePool: 0,
    behaviorLogs: 0,
  };

  const strippedWorld = walkWorld(worldData, "", opts, counts);
  const strippedWorldBytes = new TextEncoder().encode(JSON.stringify(strippedWorld));

  // --- Re-zip, preserving all entries ---
  const zippable: Record<string, Uint8Array> = {};
  const metaKey = "save_metadata.json";

  for (const [key, bytes] of Object.entries(unzipped)) {
    if (key === worldJsonKey) {
      zippable[key] = strippedWorldBytes;
    } else if (key === metaKey) {
      zippable[key] = anonymizeMetadata(bytes, counts);
    } else {
      zippable[key] = bytes;
    }
  }

  const outputBytes = zipSync(zippable);

  // --- Write output ---
  try {
    writeFileSync(outputPath, outputBytes);
  } catch (err) {
    console.error(`[anonymize-save] ERROR: Cannot write output file: ${outputPath}`);
    if (err instanceof Error) console.error(`  ${err.message}`);
    process.exit(1);
  }

  // --- Summary ---
  console.log("");
  console.log("[anonymize-save] Changes applied:");
  console.log(`  world.Timestamp replaced:               ${counts.worldTimestamp}`);
  console.log(`  save_metadata.Timestamp replaced:       ${counts.metaTimestamp}`);
  if (opts.scrubBeaverNames) {
    console.log(`  Beaver EntityName fields scrubbed:      ${counts.beaverEntityNames}`);
    console.log(`  BeaverNameService.Names pools cleared:  ${counts.beaverNamePool}`);
  }
  if (opts.scrubBehaviorLogs) {
    console.log(`  TimestampedBehaviorLog arrays cleared:  ${counts.behaviorLogs}`);
  }
  console.log("");
  console.log(
    `[anonymize-save] Size: ${inputBytes.length.toLocaleString()} bytes -> ${outputBytes.length.toLocaleString()} bytes`
  );
  console.log(`[anonymize-save] Output: ${outputPath}`);
  console.log("[anonymize-save] Done. Exit 0.");
}

main();
