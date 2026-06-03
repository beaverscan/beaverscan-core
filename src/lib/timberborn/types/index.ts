export * from "./singletons";
export * from "./entities";
export * from "./terrain";

import type { Singletons } from "./singletons";
import type { Entity } from "./entities";

// Top-level shape of the parsed world.json content.
// Confirmed against real 1.0 saves (1.0.12.6-e293177-sw and 1.0.13.0-1e60728-sw).
export interface WorldFile {
  // Game version string, e.g. "1.0.13.0-1e60728-sw".
  GameVersion: string;
  // Global service state. See Singletons for individual service types.
  Singletons: Singletons;
  // All in-world objects: buildings, beavers, bots, resources, flags, etc.
  Entities: Entity[];
  // CONFIRMED in 1.0 saves: "Timestamp" is the top-level field name.
  // Format: "YYYY-MM-DD HH:MM:SS" (wall-clock time of the save).
  // This is PII — anonymize-save.ts replaces it with "2026-01-01 00:00:00".
  // The field is present in all tested 1.0 saves (both 1.0.12.6 and 1.0.13.0).
  Timestamp?: string;
}
