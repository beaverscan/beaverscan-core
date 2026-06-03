import { gzipSync } from "fflate";

import type { SharePayloadV1 } from "./types";
import { MAX_PAYLOAD_SIZE_BYTES } from "./constants";
import { PayloadTooLargeError } from "./errors";

/**
 * Compresses a `SharePayloadV1` to a gzip-encoded `Uint8Array` using `fflate`.
 *
 * This function is PURE: `fflate.gzipSync` is deterministic and has no side effects.
 * The result is ready to send as the body of `POST /api/share`
 * with `Content-Encoding: gzip`.
 *
 * The maximum allowed output size is `MAX_PAYLOAD_SIZE_BYTES` (1 MB).
 * If the compressed payload exceeds this limit, `PayloadTooLargeError` is thrown.
 * The server enforces the same limit (HTTP 413), but the client should check first
 * to give a user-friendly error before sending.
 *
 * @param payload A fully typed `SharePayloadV1` produced by `derivePayloadForShare`.
 * @returns The gzip-compressed payload as a `Uint8Array`.
 *
 * @throws {PayloadTooLargeError} When the compressed output exceeds `MAX_PAYLOAD_SIZE_BYTES`.
 *
 * @example
 * ```ts
 * import { compressSharePayload } from "@beaverscan/core/share";
 * const compressed = compressSharePayload(payload);
 * await fetch("/api/share", {
 *   method: "POST",
 *   headers: { "Content-Type": "application/json", "Content-Encoding": "gzip" },
 *   body: compressed,
 * });
 * ```
 */
export function compressSharePayload(payload: SharePayloadV1): Uint8Array {
  const json = JSON.stringify(payload);
  const encoded = new TextEncoder().encode(json);
  const compressed = gzipSync(encoded);

  if (compressed.byteLength > MAX_PAYLOAD_SIZE_BYTES) {
    throw new PayloadTooLargeError(compressed.byteLength, MAX_PAYLOAD_SIZE_BYTES);
  }

  return compressed;
}
