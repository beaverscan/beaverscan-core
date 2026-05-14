# tests/fixtures/saves/

Test fixture saves for the BeaverScan parser and analysis suites.

All files here are anonymized Timberborn `.timber` archives. No file in this directory
(outside of `raw/`) should contain any personally identifiable information.

---

## Status

4 fixtures committed as of 2026-05-14. All from the same user session: faction Folktails,
map Oasis (256x256), vanilla 1.0 (no mods). They cover early, mid, and late game plus
an autosave. Additional map sizes and factions are still needed — see Planned fixture table.

---

## Anonymized fixture table

| Filename | Map size | Category | Status | Origin | Anonymized |
|---|---|---|---|---|---|
| `oasis-256-early-day53.timber` | 256x256 | early game (Day 53) | done | self | 2026-05-14 |
| `oasis-256-mid-day285.timber` | 256x256 | mid game (Day 285) | done | self | 2026-05-14 |
| `oasis-256-late-day510.timber` | 256x256 | late game (Day 510) | done | self | 2026-05-14 |
| `oasis-256-autosave-cycle26.timber` | 256x256 | autosave (Cycle 26, Day 6) | done | self | 2026-05-14 |

Notes on the 4 existing fixtures:
- GameVersion: `1.0.12.6-e293177-sw` (early + mid) and `1.0.13.0-1e60728-sw` (late + autosave).
- Faction: Folktails only. IronTeeth saves still needed.
- Map: Oasis (official map, name is not PII).
- No mods (`Mods: []` in save_metadata).
- late and autosave cover the same in-game moment (Day 510, Cycle 26 Day 6) — useful for
  determinism checks.

---

## Planned fixture table (still needed)

The distribution targets from the QA spec.

| Filename | Map size | Category | Status | Origin |
|---|---|---|---|---|
| `valley-4x4-healthy.timber` | 4x4 | small map | planned | TBD |
| `plateau-4x4-healthy.timber` | 4x4 | small map | planned | TBD |
| `island-4x4-healthy.timber` | 4x4 | small map | planned | TBD |
| `valley-64x64-healthy.timber` | 64x64 | early game | planned | TBD |
| `plateau-64x64-healthy.timber` | 64x64 | early game | planned | TBD |
| `canyon-64x64-healthy.timber` | 64x64 | early game | planned | TBD |
| `badlands-64x64-healthy.timber` | 64x64 | early game | planned | TBD |
| `waterfall-64x64-healthy.timber` | 64x64 | early game | planned | TBD |
| `valley-128x128-healthy.timber` | 128x128 | mid-late game | planned | TBD |
| `plateau-128x128-healthy.timber` | 128x128 | mid-late game | planned | TBD |
| `canyon-128x128-healthy.timber` | 128x128 | mid-late game | planned | TBD |
| `badlands-128x128-healthy.timber` | 128x128 | mid-late game | planned | TBD |
| `valley-128x128-drought.timber` | 128x128 | drought active | planned | TBD |
| `valley-128x128-badtide.timber` | 128x128 | badtide active | planned | TBD |
| `valley-128x128-dead.timber` | 128x128 | dead colony | planned | TBD |
| `plateau-128x128-dead.timber` | 128x128 | dead colony | planned | TBD |
| `valley-64x64-mods.timber` | 64x64 | unknown entities (mods) | planned | TBD |
| `canyon-128x128-mods.timber` | 128x128 | unknown entities (mods) | planned | TBD |
| `valley-old-version.timber` | varies | incompatible (old version) | planned | TBD |
| `valley-future-version.timber` | varies | incompatible (new version) | planned | TBD |
| `corrupted-truncated.timber` | — | corrupt (intentional) | planned | generated |
| `ironteeth-256x256-healthy.timber` | 256x256 | IronTeeth faction | planned | TBD |

Minimum for parser tests to go green (not skipped): at least one healthy fixture.
(Already met by the 4 oasis-256 fixtures above.)

---

## Anonymizer rules (scripts/anonymize-save.ts)

Confirmed against real Timberborn 1.0.x saves. Run with:

```bash
bun run scripts/anonymize-save.ts <input.timber> <output.timber> [flags]
```

### Default rules (always active)

| Field | Location | Action |
|---|---|---|
| `Timestamp` | `world.json` top-level | Replaced with `"2026-01-01 00:00:00"` |
| `Timestamp` | `save_metadata.json` | Replaced with `"01/01/2026 00:00:00"` |

### Optional flags

| Flag | What it does |
|---|---|
| `--scrub-beaver-names` | Replaces every `Components.NamedEntity.EntityName` with `"Beaver"`. Also clears `Singletons.BeaverNameService.Names` to `[]`. Beaver names are game-generated pool names, not PII by default — use this flag for the paranoid case. |
| `--scrub-behavior-logs` | Replaces every `Components.BehaviorManager.TimestampedBehaviorLog` with `[]`. Log entries contain relative day-progress counters (e.g. `"WanderRootBehavior 53.75"`), not wall-clock times — generally not PII, but available if needed. |

### Fields NOT anonymized (documented reasoning)

- `version.txt` — game version string, not PII.
- `world.GameVersion` — game version, not PII.
- `save_thumbnail.jpg` — retained for realism; vanilla maps have no faces or user-identifying text.
- `Singletons.MapNameService.Name` — name of an official map ("Oasis", etc.), not PII.
- `Singletons.FactionService.Id` — faction choice ("Folktails" / "IronTeeth"), not PII.
- `Singletons.GameCycleService`, `DayNightCycle`, `MapSize` — game state, not PII.
- No filesystem paths, Steam IDs, or Discord IDs found in vanilla 1.0 saves.
- `Singletons.SettlementNameService` — does not exist in 1.0 saves; rule removed.

---

## How to add a fixture

1. Copy the original `.timber` from Steam Cloud to `tests/fixtures/saves/raw/`.
2. Run the anonymization script:
   ```bash
   bun run scripts/anonymize-save.ts \
     tests/fixtures/saves/raw/<original.timber> \
     tests/fixtures/saves/<target-name>.timber
   ```
3. Verify the output log shows `world.Timestamp replaced: 1` and `save_metadata.Timestamp replaced: 1`.
4. Optionally pass `--scrub-beaver-names` if the save contains manually edited beaver names.
5. Update the Anonymized fixture table above: add a row with origin and the date `YYYY-MM-DD`.
6. Add a comment to the file header if needed: `// origin: discord-user-xxx, anonymized 2026-mm-dd`.
7. Commit only the anonymized file. Never commit anything inside `raw/`.

---

## How to generate the corrupted fixture

The `corrupted-truncated.timber` fixture is produced by truncating a healthy save to 50%
of its byte length. This simulates a mid-write failure or a download cut short.

Using one of the existing fixtures:

```bash
INPUT=tests/fixtures/saves/oasis-256-early-day53.timber
OUTPUT=tests/fixtures/saves/corrupted-truncated.timber
SIZE=$(stat -c%s "$INPUT")
HALF=$((SIZE / 2))
dd if="$INPUT" of="$OUTPUT" bs=1 count=$HALF 2>/dev/null
```

---

## Origin table

| Filename | Source | Contributor / origin | Anonymized date |
|---|---|---|---|
| `oasis-256-early-day53.timber` | local saves | self | 2026-05-14 |
| `oasis-256-mid-day285.timber` | local saves | self | 2026-05-14 |
| `oasis-256-late-day510.timber` | local saves | self | 2026-05-14 |
| `oasis-256-autosave-cycle26.timber` | local saves | self | 2026-05-14 |
