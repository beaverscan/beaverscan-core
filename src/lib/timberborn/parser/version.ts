export type VersionStatus =
  | "supported"
  | "outdated"
  | "experimental"
  | "unknown";

export interface VersionInfo {
  raw: string | undefined;
  status: VersionStatus;
  // Present for every status except "supported".
  warning: string | null;
}

// Pre-1.0 format: a "v" prefix followed by digits only (e.g. "v20210917").
const PRE_1_0_REGEX = /^v\d+$/;

// 1.0.x[.y][-<hash>-<channel>] format:
//   - Starts with "1.0." followed by at least one digits segment (x).
//   - Optional fourth segment (.y).
//   - Optional build suffix: hyphen, 5–10 hex chars, hyphen, alphanumeric channel.
//   Examples (all real game builds):
//     "1.0.0"             — plain release
//     "1.0.13"            — three-part plain
//     "1.0.13.1"          — four-part plain
//     "1.0.13.0-1e60728-sw"  — 1.0 with build hash + channel (confirmed 1.0 format)
//     "1.0.12.6-e293177-sw"  — same pattern
const V1_0_REGEX = /^1\.0\.\d+(?:\.\d+)?(?:-[0-9a-f]{5,10}-[a-z0-9]+)?$/;

// Any version starting with a major > 1 (e.g. "2.0.0", "3.1.2.0").
const FUTURE_MAJOR_REGEX = /^([2-9]|\d{2,})\./;

export function classifyGameVersion(raw: string | undefined): VersionInfo {
  if (raw === undefined || typeof raw !== "string") {
    return {
      raw: undefined,
      status: "unknown",
      warning:
        'No "GameVersion" string found in this save. Version compatibility cannot be determined.',
    };
  }

  if (PRE_1_0_REGEX.test(raw)) {
    return {
      raw,
      status: "outdated",
      warning: "Pre-1.0 save; analysis may be incomplete.",
    };
  }

  if (V1_0_REGEX.test(raw)) {
    return { raw, status: "supported", warning: null };
  }

  if (FUTURE_MAJOR_REGEX.test(raw)) {
    return {
      raw,
      status: "experimental",
      warning: `Newer game version than known to this parser (detected: ${raw}). Results may be inaccurate.`,
    };
  }

  return {
    raw,
    status: "unknown",
    warning: `Unrecognised version format "${raw}". The parser will attempt to continue, but results may be unreliable.`,
  };
}

// Returns true when the UI should render a VersionBanner for the user.
export function shouldShowVersionBanner(info: VersionInfo): boolean {
  return info.status !== "supported";
}
