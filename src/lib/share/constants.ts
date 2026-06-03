/**
 * Maximum allowed size in bytes for a compressed SharePayloadV1.
 * Payloads exceeding this limit are rejected by POST /api/share with HTTP 413.
 * 1 MB = 1,048,576 bytes.
 */
export const MAX_PAYLOAD_SIZE_BYTES = 1_048_576;

/**
 * Current schema version of SharePayloadV1.
 * Increment when the shape changes in a backwards-incompatible way.
 */
export const CURRENT_VERSION = "v1" as const;
