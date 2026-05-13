/**
 * anonymize-save.ts
 *
 * Strips personally identifiable information from a Timberborn .timber save file.
 * A .timber file is a ZIP archive containing (at minimum) world.json.
 *
 * Usage:
 *   bun run scripts/anonymize-save.ts <input.timber> <output.timber>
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

interface StripRule {
  /**
   * Human-readable name for logging.
   */
  name: string;
  /**
   * Returns true when the (key, value, parentPath) triplet should be
   * rewritten by this rule.
   */
  matches: (key: string, value: JsonValue, parentPath: string) => boolean;
  /**
   * The replacement value. Receives the original so relative deltas can
   * be preserved.
   */
  replace: (original: JsonValue) => JsonValue;
}

// ---------------------------------------------------------------------------
// Strip rules
// ---------------------------------------------------------------------------

const STRIP_RULES: StripRule[] = [
  {
    // TODO: confirm path with real fixture — expected location:
    //   Singletons.SettlementNameService.SettlementName
    name: "settlement-name",
    matches: (key) => key === "SettlementName",
    replace: () => "Anonymized Colony",
  },
  {
    // TODO: confirm path with real fixture — expected location:
    //   Singletons.GameSaver.LastSavePath or similar metadata paths
    name: "user-file-paths",
    matches: (key, value) =>
      (key.endsWith("Path") || key.endsWith("Directory") || key === "SavePath") &&
      typeof value === "string" &&
      (value.includes("\\") || value.includes("/Users/") || value.includes("/home/")),
    replace: () => "",
  },
  {
    // TODO: confirm path with real fixture — absolute Unix timestamps
    // (Unix epoch seconds or milliseconds). Relative counts (ticks, days)
    // are NOT touched; only top-level numeric fields whose key signals
    // a wall-clock instant.
    name: "absolute-timestamps",
    matches: (key, value) =>
      typeof value === "number" &&
      (key.endsWith("Timestamp") ||
        key.endsWith("Date") ||
        key === "CreatedAt" ||
        key === "UpdatedAt" ||
        key === "LastModified"),
    replace: () => 0,
  },
  {
    // TODO: confirm path with real fixture — string ISO dates
    name: "iso-date-strings",
    matches: (key, value) =>
      typeof value === "string" &&
      (key.endsWith("Date") ||
        key.endsWith("Timestamp") ||
        key === "CreatedAt" ||
        key === "UpdatedAt") &&
      /^\d{4}-\d{2}-\d{2}/.test(value),
    replace: () => "1970-01-01T00:00:00Z",
  },
  {
    // TODO: confirm path with real fixture — Steam / Discord identifiers
    name: "platform-ids",
    matches: (key) =>
      key === "SteamId" ||
      key === "DiscordId" ||
      key === "UserId" ||
      key === "PlayerId" ||
      key.endsWith("SteamID") ||
      key.endsWith("DiscordID"),
    replace: () => "",
  },
];

// ---------------------------------------------------------------------------
// Core walker
// ---------------------------------------------------------------------------

interface ChangeSummary {
  ruleName: string;
  path: string;
  originalValue: JsonValue;
}

function stripJson(
  node: JsonValue,
  currentPath: string,
  changes: ChangeSummary[]
): JsonValue {
  if (node === null || typeof node !== "object") {
    return node;
  }

  if (Array.isArray(node)) {
    return (node as JsonArray).map((item, idx) =>
      stripJson(item, `${currentPath}[${idx}]`, changes)
    );
  }

  const obj = node as JsonObject;
  const result: JsonObject = {};

  for (const key of Object.keys(obj)) {
    const value = obj[key];
    const fullPath = currentPath ? `${currentPath}.${key}` : key;
    const matchingRule = STRIP_RULES.find((r) => r.matches(key, value, currentPath));

    if (matchingRule !== undefined) {
      changes.push({ ruleName: matchingRule.name, path: fullPath, originalValue: value });
      result[key] = matchingRule.replace(value);
    } else {
      result[key] = stripJson(value, fullPath, changes);
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

function printUsage(): void {
  console.log("Usage: bun run scripts/anonymize-save.ts <input.timber> <output.timber>");
  console.log("");
  console.log("  Strips PII from a Timberborn .timber save file.");
  console.log("  Fields stripped: settlement name, user paths, timestamps, platform IDs.");
  console.log("");
  console.log("Exit codes: 0 = ok, 1 = I/O error, 2 = unexpected structure.");
}

function main(): void {
  const args = process.argv.slice(2);

  if (args.length !== 2) {
    printUsage();
    // Missing args is a usage error, not I/O — exit 1 to signal incorrect invocation.
    process.exit(args.length === 0 ? 0 : 1);
  }

  const [inputPath, outputPath] = args;

  // --- Read input ---
  let inputBytes: Uint8Array;
  try {
    const buf = readFileSync(inputPath);
    inputBytes = new Uint8Array(buf);
  } catch (err) {
    console.error(`[anonymize-save] ERROR: Cannot read input file: ${inputPath}`);
    if (err instanceof Error) {
      console.error(`  ${err.message}`);
    }
    process.exit(1);
  }

  console.log(`[anonymize-save] Input:  ${inputPath} (${inputBytes.length} bytes)`);

  // --- Decompress ZIP ---
  let unzipped: Unzipped;
  try {
    unzipped = unzipSync(inputBytes);
  } catch (err) {
    console.error("[anonymize-save] ERROR: Failed to unzip. File may not be a valid .timber archive.");
    if (err instanceof Error) {
      console.error(`  ${err.message}`);
    }
    process.exit(2);
  }

  // --- Locate world.json ---
  // The entry key is the path inside the ZIP (e.g. "world.json" or "save/world.json").
  const worldJsonKey = Object.keys(unzipped).find(
    (k) => k === "world.json" || k.endsWith("/world.json")
  );

  if (worldJsonKey === undefined) {
    console.error(
      "[anonymize-save] ERROR: No world.json found in archive. Entries present: " +
        Object.keys(unzipped).join(", ")
    );
    process.exit(2);
  }

  // --- Parse JSON ---
  let worldData: JsonValue;
  const worldBytes = unzipped[worldJsonKey];
  const worldText = new TextDecoder().decode(worldBytes);

  try {
    worldData = JSON.parse(worldText) as JsonValue;
  } catch (err) {
    console.error("[anonymize-save] ERROR: world.json is not valid JSON.");
    if (err instanceof Error) {
      console.error(`  ${err.message}`);
    }
    process.exit(2);
  }

  // --- Strip PII ---
  const changes: ChangeSummary[] = [];
  const strippedData = stripJson(worldData, "", changes);

  if (changes.length === 0) {
    console.log("[anonymize-save] No PII fields found (rules may need path verification with a real fixture).");
  } else {
    console.log(`[anonymize-save] Stripped ${changes.length} field(s):`);
    for (const change of changes) {
      const originalPreview =
        typeof change.originalValue === "string"
          ? `"${change.originalValue.slice(0, 40)}${change.originalValue.length > 40 ? "..." : ""}"`
          : String(change.originalValue);
      console.log(`  [${change.ruleName}] ${change.path} — was: ${originalPreview}`);
    }
  }

  // --- Re-serialize ---
  const strippedText = JSON.stringify(strippedData);
  const strippedBytes = new TextEncoder().encode(strippedText);

  // --- Re-zip, preserving all other entries ---
  const zippable: Record<string, Uint8Array> = {};
  for (const [key, bytes] of Object.entries(unzipped)) {
    if (key === worldJsonKey) {
      zippable[key] = strippedBytes;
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
    if (err instanceof Error) {
      console.error(`  ${err.message}`);
    }
    process.exit(1);
  }

  console.log(`[anonymize-save] Output: ${outputPath} (${outputBytes.length} bytes)`);
  console.log("[anonymize-save] Done.");
}

main();
