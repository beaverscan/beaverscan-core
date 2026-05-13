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

// 1.0.x.y or 1.0.x format: starts with "1.0." and has 3 or 4 all-digit segments.
const V1_0_REGEX = /^1\.0\.\d+(?:\.\d+)?$/;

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
