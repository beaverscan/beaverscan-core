/**
 * Public facade for the `src/lib/share/` domain module.
 *
 * This module provides:
 * 1. The versioned payload type (`SharePayloadV1`) — the JSON contract between core and app.
 * 2. The pure derive function (`derivePayloadForShare`) — strips PII and derives the payload.
 * 3. The pure compress function (`compressSharePayload`) — gzip-encodes the payload for upload.
 * 4. Error classes for structured error handling.
 * 5. The size limit constant (`MAX_PAYLOAD_SIZE_BYTES`).
 *
 * Internal helpers (CATEGORY_TO_KIND mapping, deriveSettlementName, etc.) are NOT exported.
 * Consumers should only import from this index, not from sub-modules directly.
 *
 * @module share
 *
 * @example
 * ```ts
 * // In beaverscan-app (via workspace file: dependency):
 * import {
 *   type SharePayloadV1,
 *   derivePayloadForShare,
 *   compressSharePayload,
 *   MAX_PAYLOAD_SIZE_BYTES,
 *   UnknownShareFieldError,
 * } from "@beaverscan/core/lib/share";
 *
 * // Derive:
 * const payload = derivePayloadForShare(
 *   { world, production, drought, power, postmortem: null },
 *   { includeSettlementName: false, includeTimestamps: false, includePostmortem: false }
 * );
 *
 * // Compress:
 * const compressed = compressSharePayload(payload); // Uint8Array
 *
 * // Upload:
 * await fetch("/api/share", {
 *   method: "POST",
 *   headers: { "Content-Type": "application/json", "Content-Encoding": "gzip" },
 *   body: compressed,
 * });
 * ```
 *
 * NOTE (MVP limitation): During semana 9-10, beaverscan-app imports this module via
 * workspace path (`file:../beaverscan-core`). Publishing as `@beaverscan/core` on npm
 * is deferred to mes 4+ (requires restructuring core from Next.js app to library build).
 * The exports below are ready for that future publish — they just require a `package.json`
 * `"exports"` field that points to the compiled output.
 */

// ----- Public types -----

export type {
  SharePayloadV1,
  BuildingKind,
  ShareBuildingPoint,
  // Re-exported analysis types for convenience (single import point for app):
  ProductionBalance,
  DroughtSummary,
  PowerSummary,
  Postmortem,
} from "./types";

// ----- Domain functions -----

/**
 * Derives a privacy-safe `SharePayloadV1` from in-memory analysis results.
 *
 * Pure function — no side effects, no I/O. Strips PII per user options.
 *
 * @throws {UnknownShareFieldError} When a building template is not in the catalog.
 *
 * @example
 * ```ts
 * const payload = derivePayloadForShare(
 *   { world, production, drought, power, postmortem },
 *   { includeSettlementName: false, includeTimestamps: false, includePostmortem: true }
 * );
 * ```
 */
export { derivePayloadForShare } from "./derive";

/**
 * Compresses a `SharePayloadV1` to gzip-encoded bytes using `fflate`.
 *
 * Pure function. Throws `PayloadTooLargeError` if output exceeds `MAX_PAYLOAD_SIZE_BYTES`.
 *
 * @example
 * ```ts
 * const bytes = compressSharePayload(payload); // Uint8Array
 * ```
 */
export { compressSharePayload } from "./compress";

// ----- Error classes -----

/**
 * Thrown when a WorldFile field is not whitelisted in SharePayloadV1.
 * Forces a human decision rather than silently including unknown data.
 */
export { UnknownShareFieldError, PayloadTooLargeError } from "./errors";

// ----- Constants -----

/**
 * Maximum compressed payload size in bytes (1 MB = 1,048,576 bytes).
 * POST /api/share returns HTTP 413 if this is exceeded.
 */
export { MAX_PAYLOAD_SIZE_BYTES, CURRENT_VERSION } from "./constants";
