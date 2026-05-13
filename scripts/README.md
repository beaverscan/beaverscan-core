# scripts/

Helper scripts for BeaverScan development. Run with Bun.

---

## anonymize-save.ts

Strips personally identifiable information from a Timberborn `.timber` save file before
it can be committed as a test fixture.

### Usage

```bash
bun run scripts/anonymize-save.ts <input.timber> <output.timber>
```

Example:

```bash
bun run scripts/anonymize-save.ts \
  tests/fixtures/saves/raw/my-colony.timber \
  tests/fixtures/saves/valley-128x128-healthy.timber
```

### What it strips

| Field / rule | Key pattern matched | Replacement | Verification status |
|---|---|---|---|
| Settlement name | `SettlementName` | `"Anonymized Colony"` | TODO: confirm path with real fixture |
| User file paths | `*Path`, `*Directory`, `SavePath` (only if contains `\` or `/Users/` or `/home/`) | `""` | TODO: confirm path with real fixture |
| Absolute numeric timestamps | `*Timestamp`, `*Date`, `CreatedAt`, `UpdatedAt`, `LastModified` (numeric) | `0` | TODO: confirm path with real fixture |
| ISO date strings | `*Date`, `*Timestamp`, `CreatedAt`, `UpdatedAt` (string matching `YYYY-MM-DD`) | `"1970-01-01T00:00:00Z"` | TODO: confirm path with real fixture |
| Platform IDs | `SteamId`, `DiscordId`, `UserId`, `PlayerId`, `*SteamID`, `*DiscordID` | `""` | TODO: confirm path with real fixture |

Fields marked **TODO** have rules that follow the expected Timberborn save schema but have
not yet been validated against a real `.timber` file. When the first real save arrives,
run the script, inspect the log output, and update this table accordingly.

Relative time counters (in-game ticks, days of season, etc.) are NOT touched. Only
wall-clock absolute values are zeroed.

### Exit codes

| Code | Meaning |
|---|---|
| 0 | Success |
| 1 | I/O error (file not found, permission denied, cannot write output) |
| 2 | Unexpected structure (not a valid ZIP, no `world.json` entry, invalid JSON) |

---

## Policy — never commit PII saves

- `tests/fixtures/saves/raw/` is gitignored. It is the holding area for original files
  received from the community.
- Everything under `tests/fixtures/saves/` (excluding `raw/`) MUST have passed through
  this script before being committed.
- Each committed fixture should carry a comment in `tests/fixtures/saves/README.md`
  noting its origin and anonymization date.
- If in doubt, run the script. It is idempotent: running it twice on an already-anonymized
  file changes nothing.
