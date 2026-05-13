export * from "./singletons";
export * from "./entities";
export * from "./terrain";

import type { Singletons } from "./singletons";
import type { Entity } from "./entities";

// Top-level shape of the parsed world.json content.
// All optional top-level fields beyond GameVersion and Singletons need fixture confirmation.
export interface WorldFile {
  // Game version string, e.g. "0.6.8.0".
  GameVersion: string;
  // Global service state. See Singletons for individual service types.
  Singletons: Singletons;
  // All in-world objects: buildings, beavers, bots, resources, flags, etc.
  Entities: Entity[];
  // TODO: verify with real fixture — confirm whether a top-level timestamp key exists
  // and what its exact name is ("Timestamp", "SaveTime", "CreatedAt", or absent).
}
