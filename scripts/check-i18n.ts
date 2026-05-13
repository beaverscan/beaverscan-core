/**
 * i18n key parity checker.
 *
 * Compares all leaf keys in messages/en.json against messages/es.json.
 * Exits with code 1 if any key present in 'en' is missing from 'es'.
 *
 * Keys whose value starts with '__TODO_ES__:' are considered present — they
 * are provisional translations awaiting human review, not missing entries.
 *
 * Usage: bun scripts/check-i18n.ts
 */

import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function loadJson(locale: string): Record<string, unknown> {
  const filePath = join(ROOT, "messages", `${locale}.json`);
  const raw = readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as Record<string, unknown>;
}

/**
 * Recursively collect all dot-separated leaf key paths from a nested object.
 * E.g. { a: { b: "v" } } => ["a.b"]
 */
function collectKeys(
  obj: Record<string, unknown>,
  prefix = ""
): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys;
}

/**
 * Resolve a dot-separated key path against a nested object.
 * Returns undefined if any segment is missing.
 */
function resolvePath(
  obj: Record<string, unknown>,
  path: string
): unknown {
  return path.split(".").reduce<unknown>((acc, segment) => {
    if (acc !== null && typeof acc === "object") {
      return (acc as Record<string, unknown>)[segment];
    }
    return undefined;
  }, obj);
}

const en = loadJson("en");
const es = loadJson("es");

const enKeys = collectKeys(en);
const missing: string[] = [];

for (const key of enKeys) {
  const esValue = resolvePath(es, key);
  if (esValue === undefined || esValue === null) {
    missing.push(key);
  }
  // __TODO_ES__ marker values count as present — do not flag them.
}

if (missing.length > 0) {
  console.error(
    `[check-i18n] ${missing.length} key(s) present in en.json but missing from es.json:\n`
  );
  for (const k of missing) {
    console.error(`  - ${k}`);
  }
  process.exit(1);
}

console.warn(
  `[check-i18n] OK — all ${enKeys.length} key(s) from en.json are present in es.json.`
);
