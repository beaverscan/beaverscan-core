/**
 * bench-mapcanvas.ts
 *
 * Synthetic benchmark for the data-extraction layer used by MapCanvas.
 * Does NOT test React rendering (that is qa-engineer, tarea #9 with jsdom).
 *
 * Measures:
 *   1. parseTimber()            — build + parse a synthetic 4×4 save
 *   2. getHeights(world)        — terrain data extraction
 *   3. getFinishedBuildingPoints(world) — coordinate narrowing + catalog lookup
 *
 * Run with: bun scripts/bench-mapcanvas.ts
 *
 * Target: <100ms total for a 4×4 synthetic map.
 */

import { buildFakeTimberBuffer } from "./build-fake-timber";
import { parseTimber } from "../src/lib/timberborn/parser";
import { getHeights, getMapSize } from "../src/lib/timberborn/world/summary";
import { getFinishedBuildingPoints } from "../src/lib/timberborn/world/buildings";

// ---------------------------------------------------------------------------
// Synthetic map fixtures
// ---------------------------------------------------------------------------

/** Creates a 4×4 world with varied heights and a mix of finished buildings. */
function make4x4World() {
  return buildFakeTimberBuffer({
    mapSize: { X: 4, Y: 4 },
    singletons: {
      TerrainMap: {
        Heights: [1, 1, 2, 2, 1, 3, 3, 2, 2, 3, 4, 3, 2, 2, 3, 2],
      },
    },
    entities: [
      // Finished lodge — known catalog template, has BlockObject coords
      {
        Id: "ent-001",
        Template: "Lodge",
        Components: {
          // 1.0 schema: finished = has BlockObject, no ConstructionSite/natural flags
          BlockObject: { Coordinates: { X: 1, Y: 1, Z: 1 }, Orientation: "Cw0" },
        },
      },
      // Finished lumberyard — coord fallback via CoordinateBlock (BlockObject present but no Coordinates)
      {
        Id: "ent-002",
        Template: "Lumberyard",
        Components: {
          BlockObject: {},
          CoordinateBlock: { Coordinates: { X: 2, Y: 2, Z: 3 }, Orientation: "Cw0" },
        },
      },
      // Finished unknown template — not in catalog, uses PositionableBlock for coord fallback
      {
        Id: "ent-003",
        Template: "FutureGameBuilding",
        Components: {
          BlockObject: {},
          PositionableBlock: { Coordinates: { X: 3, Y: 0, Z: 2 }, Orientation: "Cw90" },
        },
      },
      // Finished building without any coordinate component — excluded from map
      {
        Id: "ent-004",
        Template: "Lodge",
        Components: {
          BlockObject: {},
          // no Coordinates in any fallback — will be excluded from map
        },
      },
      // Under-construction building — excluded
      {
        Id: "ent-005",
        Template: "Lodge",
        Components: {
          BlockObject: { Coordinates: { X: 0, Y: 0, Z: 1 }, Orientation: "Cw0" },
          ConstructionSite: {},
        },
      },
      // Beaver — no BlockObject, excluded
      {
        Id: "ent-006",
        Template: "BeaverAdult",
        Components: { Character: { Alive: true } },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Benchmark runner
// ---------------------------------------------------------------------------

function bench(label: string, fn: () => void): number {
  const t0 = performance.now();
  fn();
  const elapsed = performance.now() - t0;
  console.log(`  [bench] ${label}: ${elapsed.toFixed(3)}ms`);
  return elapsed;
}

function run() {
  console.log("=== bench-mapcanvas ===");
  console.log(`Bun ${process.version ?? "(version unavailable)"}`);
  console.log("");

  // ---- Step 1: build buffer (not timed — this is test scaffolding overhead) ----
  const buffer = make4x4World();
  console.log(`Fake .timber buffer: ${buffer.byteLength} bytes`);
  console.log("");

  // ---- Step 2: parse ----
  let world;
  const parseMs = bench("parseTimber(4×4)", () => {
    const result = parseTimber(buffer);
    if (!result.ok) {
      throw new Error(`parseTimber failed: ${JSON.stringify(result.error)}`);
    }
    world = result.value.world;
  });

  if (!world) throw new Error("world not assigned");

  // ---- Step 3: getHeights ----
  let heights: number[] | null = null;
  const heightsMs = bench("getHeights(world)", () => {
    heights = getHeights(world!);
  });

  if (heights === null) {
    throw new Error("getHeights returned null — synthetic world is malformed");
  }

  // ---- Step 4: getMapSize ----
  // reason: TypeScript cannot see through the bench() callback so it keeps
  // mapSize as null even after assignment; the cast restores the intended type.
  let mapSize = null as { x: number; y: number } | null;
  bench("getMapSize(world)", () => {
    mapSize = getMapSize(world!);
  });

  // ---- Step 5: getFinishedBuildingPoints ----
  let points;
  const buildingsMs = bench("getFinishedBuildingPoints(world)", () => {
    points = getFinishedBuildingPoints(world!);
  });

  // ---- Results ----
  console.log("");
  console.log("--- Results ---");
  console.log(`  Map size:        ${mapSize ? `${mapSize.x}×${mapSize.y}` : "null"}`);
  console.log(`  Heights count:   ${(heights as number[]).length} tiles`);
  console.log(`  Building points: ${points ? (points as unknown[]).length : 0} rendered`);
  console.log(`    (ent-004 excluded: no coordinate component)`);
  console.log(`    (ent-005 excluded: IsFinished=false)`);
  console.log(`    (ent-006 excluded: no Buildable)`);
  console.log("");

  const total = parseMs + heightsMs + buildingsMs;
  console.log(`  Total measured:  ${total.toFixed(3)}ms`);
  console.log(`  Target:          <100ms`);
  console.log(`  Status:          ${total < 100 ? "PASS" : "SLOW — investigate"}`);

  if (points) {
    console.log("");
    console.log("--- Building points detail ---");
    for (const p of points as { entityId: string; templateName: string; category: string | null; x: number; y: number; z: number }[]) {
      console.log(
        `  ${p.entityId}  ${p.templateName.padEnd(25)} cat=${String(p.category).padEnd(12)} x=${p.x} y=${p.y} z=${p.z}`
      );
    }
  }

  console.log("");
  console.log("=== bench-mapcanvas done ===");
}

run();
