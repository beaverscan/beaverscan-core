/**
 * smoke.test.ts
 *
 * Smoke tests for the .timber parser infrastructure.
 *
 * Behavior when no fixtures exist: the suite passes green with a descriptive skip.
 * Behavior when fixtures exist: each .timber file is decompressed and its world.json
 * is validated at the structural level (not semantically).
 *
 * Fixtures live in tests/fixtures/saves/ (not raw/).
 * See tests/fixtures/saves/README.md for how to add fixtures.
 */

import { describe, it, expect } from "vitest";
import { readdirSync, statSync } from "fs";
import { readFile } from "fs/promises";
import { join } from "path";
import { unzipSync } from "fflate";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const FIXTURES_DIR = join(import.meta.dirname, "../fixtures/saves");

/**
 * Returns all .timber files directly inside FIXTURES_DIR (not raw/, not subdirs).
 * Files in raw/ are not anonymized and must never be read by tests.
 */
function collectTimberFixtures(): string[] {
  let entries: string[];
  try {
    entries = readdirSync(FIXTURES_DIR);
  } catch {
    return [];
  }

  return entries
    .filter((name) => name.endsWith(".timber"))
    .filter((name) => {
      const fullPath = join(FIXTURES_DIR, name);
      return statSync(fullPath).isFile();
    })
    .map((name) => join(FIXTURES_DIR, name));
}

/**
 * Returns true when the fixture filename signals that it is intentionally corrupted
 * and should therefore fail to parse.
 */
function isCorruptFixture(filePath: string): boolean {
  const base = filePath.split("/").pop() ?? "";
  return base.includes("corrupted") || base.includes("corrupt");
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

const fixtures = collectTimberFixtures();

describe("parser smoke", () => {
  if (fixtures.length === 0) {
    it.skip(
      "no .timber fixtures found — add anonymized saves to tests/fixtures/saves/ to enable these tests (see README.md in that directory)",
      () => {
        // intentionally empty: skip body is never executed
      }
    );
    return;
  }

  for (const fixturePath of fixtures) {
    const fixtureName = fixturePath.split("/").pop() ?? fixturePath;
    const expectCorrupt = isCorruptFixture(fixturePath);

    if (expectCorrupt) {
      it(`${fixtureName} — corrupted fixture throws on unzip`, async () => {
        const buffer = await readFile(fixturePath);
        const bytes = new Uint8Array(buffer);

        expect(() => unzipSync(bytes)).toThrow();
      });
    } else {
      it(`${fixtureName} — decompresses without error`, async () => {
        const buffer = await readFile(fixturePath);
        const bytes = new Uint8Array(buffer);

        expect(() => unzipSync(bytes)).not.toThrow();
      });

      it(`${fixtureName} — contains a world.json entry`, async () => {
        const buffer = await readFile(fixturePath);
        const bytes = new Uint8Array(buffer);
        const unzipped = unzipSync(bytes);

        const worldKey = Object.keys(unzipped).find(
          (k) => k === "world.json" || k.endsWith("/world.json")
        );

        expect(worldKey).toBeDefined();
      });

      it(`${fixtureName} — world.json starts with '{'`, async () => {
        const buffer = await readFile(fixturePath);
        const bytes = new Uint8Array(buffer);
        const unzipped = unzipSync(bytes);

        const worldKey = Object.keys(unzipped).find(
          (k) => k === "world.json" || k.endsWith("/world.json")
        ) as string;

        const worldText = new TextDecoder().decode(unzipped[worldKey]);
        expect(worldText.trimStart().charAt(0)).toBe("{");
      });
    }
  }
});
