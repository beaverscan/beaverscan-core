import type { WorldFile } from "../types";

export type ParseError =
  | { kind: "invalid-json"; message: string }
  | { kind: "not-world-file"; reason: string };

// Minimal structural check: we only require the three top-level fields
// that are essential for the rest of the pipeline. All internal field
// verification is deferred to fixtures and downstream consumers.
function isWorldFile(value: unknown): value is WorldFile {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  if (typeof candidate["GameVersion"] !== "string") {
    return false;
  }

  if (
    typeof candidate["Singletons"] !== "object" ||
    candidate["Singletons"] === null
  ) {
    return false;
  }

  if (!Array.isArray(candidate["Entities"])) {
    return false;
  }

  return true;
}

export function parseWorldJson(
  text: string
): { ok: true; value: WorldFile } | { ok: false; error: ParseError } {
  // reason: JSON.parse throws on any malformed input; catch gives us the message.
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "JSON.parse failed";
    return { ok: false, error: { kind: "invalid-json", message } };
  }

  if (!isWorldFile(parsed)) {
    const reason = buildNotWorldFileReason(parsed);
    return { ok: false, error: { kind: "not-world-file", reason } };
  }

  return { ok: true, value: parsed };
}

// Produces a human-readable reason string for the not-world-file error.
// Checked in order of precedence so the first failing field is reported.
function buildNotWorldFileReason(parsed: unknown): string {
  if (typeof parsed !== "object" || parsed === null) {
    return `Parsed value is ${parsed === null ? "null" : typeof parsed}, expected object`;
  }

  const candidate = parsed as Record<string, unknown>;

  if (typeof candidate["GameVersion"] !== "string") {
    return `Missing or non-string "GameVersion" field`;
  }

  if (
    typeof candidate["Singletons"] !== "object" ||
    candidate["Singletons"] === null
  ) {
    return `Missing or non-object "Singletons" field`;
  }

  if (!Array.isArray(candidate["Entities"])) {
    return `Missing or non-array "Entities" field`;
  }

  // Fallback — should not be reached given the guard above.
  return "Unknown schema mismatch";
}
