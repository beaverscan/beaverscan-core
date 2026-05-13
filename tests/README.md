# Tests

This directory contains all tests for `beaverscan-core`.

## Test runner

The primary test runner is **Vitest** (`vitest run`). Run via:

```bash
make test          # vitest run (all tests, all environments)
bun run test       # same
bun run test:watch # vitest watch mode
```

`bun test` (Bun's native runner) also works for the bun-compatible subset:
- `tests/parser/`, `tests/catalog/`, `tests/world/`, `tests/stores/` — fully compatible.
- `tests/components/` — tests are **skipped** in `bun test` (require jsdom + Vitest);
  they run fully under `make test`.

See [jsdom and bun compatibility](#jsdom-and-bun-compatibility) for why.

---

## Directory structure

```
tests/
├── catalog/              # Catalog integrity + lookup helpers
│   ├── coverage.test.ts  # Catalog covers all buildings referenced in fixtures
│   ├── index.test.ts     # getBuilding, getGood, getRecipe lookups
│   └── integrity.test.ts # assertCatalogIntegrity: no duplicate IDs, cross-refs valid
├── components/           # React component visual tests (require jsdom + Vitest)
│   └── drop-zone.test.tsx
├── fixtures/
│   └── saves/            # Anonymized .timber save fixtures (see §Adding fixtures)
├── lighthouse/           # Lighthouse report output (JSON, auto-generated)
│   ├── landing-mobile.json
│   ├── landing-desktop.json
│   ├── dashboard-empty-mobile.json
│   └── dashboard-empty-desktop.json
├── parser/               # Parser unit tests (unzip, parse, version, integration)
│   ├── parse.test.ts
│   ├── parseTimber.test.ts
│   ├── smoke.test.ts
│   ├── unzip.test.ts
│   └── version.test.ts
├── stores/               # Zustand store state machine tests
│   └── world-store.test.ts
├── world/                # Pure world helper tests (summary, buildings)
│   ├── buildings.test.ts
│   └── summary.test.ts
├── setup-bun.ts          # Bun test preload — patches vi.mock to no-op, injects DOM stub
└── README.md             # This file
```

---

## Adding save fixtures

Use the `/add-save-fixture` Claude skill (defined in `.claude/commands/`).

Manual steps:
1. Place the raw `.timber` file in a temp location.
2. Run `bun scripts/anonymize-save.ts <path>` — strips settlement name, timestamps, paths.
3. Move the anonymized file to `tests/fixtures/saves/`.
4. Add a comment to the fixture file header: `// origin: discord-user-xxx, anonymized YYYY-MM-DD`.

Target distribution: see [QA spec](../AGENTS.md) §Fixtures for the full matrix (map sizes, states, mods).

---

## Running component tests

Component tests in `tests/components/` render React components using `@testing-library/react` with jsdom. They require Vitest's jsdom environment:

```bash
make test                                      # runs all tests including components
bunx vitest run tests/components/              # run only component tests
```

Component tests are **skipped** under `bun test` because:
- Bun's native runner does not support jsdom.
- `fflate` binary operations behave differently under happy-dom's TypedArray shims.
- `vi.mock` is hoisted by bun at compile time and would leak into the parser/world tests.

The skip guard is `it.skipIf(!process.env.VITEST)` in each component test file.

### jsdom and bun compatibility

In Vitest, each test file runs in its own worker with a clean module registry. `vi.mock(...)` calls are scoped to that worker and cannot affect other files.

In `bun test`, all test files share a single process. Bun hoists `vi.mock(...)` calls at compile time (before any runtime code), so they register globally in bun's module cache before any preload can intercept them.

`tests/setup-bun.ts` (registered in `bunfig.toml` `[test].preload`) patches `vi.mock` to a no-op at runtime for module-level calls that are NOT hoisted. It also injects basic happy-dom globals for tests that render HTML. It does not prevent hoisted mocks — which is why the component tests use `it.skipIf(!isVitest)` as the final guard.

---

## Running Lighthouse locally

```bash
bun run build              # build production output first
bun run lighthouse:local   # run Lighthouse on the production build
```

Reports are saved to `tests/lighthouse/` as JSON.

### What is audited

| Report name                     | URL                  | Notes                                           |
|---------------------------------|----------------------|-------------------------------------------------|
| `landing-mobile.json`           | `/en/`               | Full page load, no store state needed           |
| `landing-desktop.json`          | `/en/`               | Desktop form factor                             |
| `dashboard-empty-mobile.json`   | `/en/dashboard`      | Store is idle — EmptyState component shown      |
| `dashboard-empty-desktop.json`  | `/en/dashboard`      | Desktop form factor                             |

The "dashboard with save loaded" scenario (after a `.timber` file is analyzed) requires
client-side store hydration which cannot be automated headlessly in the current setup.
It will be measured manually during week 11 dogfooding. See PLAN.md §8.

### Thresholds

| Phase      | Performance | Accessibility |
|------------|-------------|---------------|
| Week 3-4   | >= 80       | >= 80         |
| Week 11    | >= 90       | >= 90         |

### If Chrome is not available

`chrome-launcher` looks for Chrome/Chromium in standard system paths. If not found:

```
Error: No Chrome installations found.
Try running with CHROME_PATH=/path/to/chrome-binary
```

To run on a server without Chrome:
1. Install Chromium: `sudo apt-get install chromium-browser`
2. Or set `CHROME_PATH`: `CHROME_PATH=$(which chromium) bun run lighthouse:local`

---

## Coverage

Coverage is collected via `@vitest/coverage-v8`. Run:

```bash
bun run test -- --coverage
```

Thresholds (enforced in `vitest.config.ts`) apply to `src/lib/timberborn/parser/**`:
- Lines: 90%
- Functions: 90%
- Branches: 85%
- Statements: 90%

No threshold is set for `src/lib/timberborn/world/**` yet — coverage for that module
will be re-evaluated after week 5-8 analysis tests are added.

---

## Determinism rule

All tests that exercise pure functions must be deterministic: the same input must
produce the same output on every run. Tests that verify this are in the `performance.test.ts`
file (parser) and in `summary.test.ts` (world helpers).
