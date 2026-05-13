# tests/fixtures/saves/

Test fixture saves for the BeaverScan parser and analysis suites.

All files here are anonymized Timberborn `.timber` archives. No file in this directory
(outside of `raw/`) should contain any personally identifiable information.

---

## Status

No fixtures have been committed yet. The user will copy `.timber` files from Steam Cloud
into `raw/` and run the anonymization script. See "How to add a fixture" below.

---

## Planned fixture table

The distribution targets from the QA spec. Add a row and check the box when a fixture
lands.

| Filename | Map size | Category | Status | Origin | Anonymized |
|---|---|---|---|---|---|
| `valley-4x4-healthy.timber` | 4x4 | small map | planned | TBD | — |
| `plateau-4x4-healthy.timber` | 4x4 | small map | planned | TBD | — |
| `island-4x4-healthy.timber` | 4x4 | small map | planned | TBD | — |
| `valley-64x64-healthy.timber` | 64x64 | early game | planned | TBD | — |
| `plateau-64x64-healthy.timber` | 64x64 | early game | planned | TBD | — |
| `canyon-64x64-healthy.timber` | 64x64 | early game | planned | TBD | — |
| `badlands-64x64-healthy.timber` | 64x64 | early game | planned | TBD | — |
| `waterfall-64x64-healthy.timber` | 64x64 | early game | planned | TBD | — |
| `valley-128x128-healthy.timber` | 128x128 | mid-late game | planned | TBD | — |
| `plateau-128x128-healthy.timber` | 128x128 | mid-late game | planned | TBD | — |
| `canyon-128x128-healthy.timber` | 128x128 | mid-late game | planned | TBD | — |
| `badlands-128x128-healthy.timber` | 128x128 | mid-late game | planned | TBD | — |
| `valley-128x128-drought.timber` | 128x128 | drought active | planned | TBD | — |
| `valley-128x128-badtide.timber` | 128x128 | badtide active | planned | TBD | — |
| `canyon-128x128-healthy.timber` | 128x128 | mid-late game | planned | TBD | — |
| `plateau-128x128-healthy-b.timber` | 128x128 | mid-late game | planned | TBD | — |
| `valley-256x256-healthy.timber` | 256x256 | max size | planned | TBD | — |
| `plateau-256x256-healthy.timber` | 256x256 | max size | planned | TBD | — |
| `canyon-256x256-healthy.timber` | 256x256 | max size | planned | TBD | — |
| `badlands-256x256-healthy.timber` | 256x256 | max size | planned | TBD | — |
| `valley-128x128-dead.timber` | 128x128 | dead colony | planned | TBD | — |
| `plateau-128x128-dead.timber` | 128x128 | dead colony | planned | TBD | — |
| `valley-64x64-mods.timber` | 64x64 | unknown entities (mods) | planned | TBD | — |
| `canyon-128x128-mods.timber` | 128x128 | unknown entities (mods) | planned | TBD | — |
| `valley-old-version.timber` | varies | incompatible (old version) | planned | TBD | — |
| `valley-future-version.timber` | varies | incompatible (new version) | planned | TBD | — |
| `corrupted-truncated.timber` | — | corrupt (intentional) | planned | generated | — |

Minimum for parser tests to go green (not skipped): at least one of the 128x128 healthy
fixtures.

---

## How to add a fixture

1. Copy the original `.timber` from Steam Cloud to `tests/fixtures/saves/raw/`.
2. Run the anonymization script:
   ```bash
   bun run scripts/anonymize-save.ts \
     tests/fixtures/saves/raw/<original.timber> \
     tests/fixtures/saves/<target-name>.timber
   ```
3. Verify the output log shows the expected fields were stripped.
4. Update the table above: add a row with origin (Discord username, Workshop ID,
   or "self") and the anonymization date (YYYY-MM-DD).
5. Commit only the anonymized file. Never commit anything inside `raw/`.

---

## How to generate the corrupted fixture

The `corrupted-truncated.timber` fixture is produced by truncating a healthy save to 50%
of its byte length. This simulates a mid-write failure or a download cut short.

Once `valley-64x64-healthy.timber` exists:

```bash
# Truncate to 50% using dd
INPUT=tests/fixtures/saves/valley-64x64-healthy.timber
OUTPUT=tests/fixtures/saves/corrupted-truncated.timber
SIZE=$(stat -c%s "$INPUT")
HALF=$((SIZE / 2))
dd if="$INPUT" of="$OUTPUT" bs=1 count=$HALF 2>/dev/null
```

Alternatively, a small Bun script `scripts/make-corrupted.ts` can be added later to
automate this (not yet created — add it when the source fixture exists).

---

## Origin table (fill in when fixtures land)

| Filename | Source | Contributor / origin | Anonymized date |
|---|---|---|---|
| _(none yet)_ | — | — | — |
