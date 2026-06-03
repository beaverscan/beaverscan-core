/**
 * Thrown by `derivePayloadForShare` when a field is encountered in WorldFile
 * that is not whitelisted in SharePayloadV1.
 *
 * This error is intentional — it forces a human reviewer to decide whether the
 * new field should be included in the share payload or explicitly discarded.
 * Silent black-listing is NOT the policy here (see §B.4 semana-9-10.md).
 */
export class UnknownShareFieldError extends Error {
  readonly fieldName: string;

  constructor(fieldName: string) {
    super(
      `Unknown field encountered during share derivation: "${fieldName}". ` +
        "Add it to SharePayloadV1 explicitly or discard it in derivePayloadForShare. " +
        "Do NOT copy it silently."
    );
    this.name = "UnknownShareFieldError";
    this.fieldName = fieldName;
  }
}

/**
 * Thrown by `compressSharePayload` when the gzip-compressed output exceeds
 * MAX_PAYLOAD_SIZE_BYTES. The POST /api/share endpoint enforces the same limit
 * server-side (HTTP 413), but the client should check before sending.
 */
export class PayloadTooLargeError extends Error {
  readonly actualBytes: number;
  readonly limitBytes: number;

  constructor(actualBytes: number, limitBytes: number) {
    super(
      `Compressed share payload is too large: ${actualBytes} bytes (limit: ${limitBytes} bytes). ` +
        "Reduce the number of buildings or disable optional sections."
    );
    this.name = "PayloadTooLargeError";
    this.actualBytes = actualBytes;
    this.limitBytes = limitBytes;
  }
}
