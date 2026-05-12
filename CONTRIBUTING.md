# Contributing to BeaverScan

Thanks for considering a contribution. The project is small and the maintainer reviews everything personally, so a focused PR is better than a large one.

## Where to start

The contributions with the highest impact are:

1. **Template catalog updates** — when Timberborn releases a patch, the building/recipe/goods catalog in `src/lib/timberborn/catalog/` needs to stay in sync. Open an issue first describing what changed in the patch.
2. **Test fixtures** — anonymized `.timber` saves that exercise edge cases (256x256 maps, mods present, post-drought collapse, very long playthroughs). See `tests/fixtures/README.md` for the anonymization checklist.
3. **Translations** — extend `messages/<locale>.json` for a new language. Open an issue claiming the locale before starting so two people don't duplicate work.
4. **Bug fixes in the parser or analysis** — reproducible with a fixture.

For new features, open a discussion first. The project deliberately keeps a narrow scope (analyze, post-mortem, share) and not every idea fits.

## Development setup

Requires [Bun](https://bun.sh) 1.1+ (Node 22+ works as a fallback).

```bash
git clone https://github.com/<your-fork>/beaverscan-core.git
cd beaverscan-core
bun install
make dev
```

Tests:

```bash
make test
```

Lint:

```bash
make lint
```

i18n parity check before committing translation changes:

```bash
make check-i18n
```

## PR checklist

Before opening a PR:

- [ ] `make lint` passes.
- [ ] `make test` passes.
- [ ] If you touched `src/lib/timberborn/`, a fixture covers the change.
- [ ] If you touched the UI, you added the strings to `messages/en.json` and they pass `make check-i18n`.
- [ ] Commit messages are descriptive (`fix(parser): handle missing TerrainMap on small maps`).
- [ ] The PR description states what changed and why, with a screenshot if it's visible.

## Coding conventions

The project follows the conventions documented in `RULES.md`. The short version:

- TypeScript strict mode, no `any` without a comment justifying it.
- Server components by default. `"use client"` only when needed.
- No hardcoded UI strings. Everything goes through `next-intl`.
- The parser and analysis modules in `src/lib/timberborn/` are pure: no React, no DOM, no global state. They must run in Node.
- No direct hex values in JSX. Tokens live in `globals.css`.

## Save fixture anonymization

When you add a `.timber` to `tests/fixtures/`:

1. Rename the settlement to something generic (`TestColony`, `DroughtRun01`).
2. Strip your real Steam/system username from any path inside the JSON if it appears.
3. Reset the save's wall-clock timestamps to a fixed date (`2024-01-01T00:00:00Z`).
4. Document in `tests/fixtures/README.md`: which game version, which case it exercises, expected parser output (rows in entities, map size).

## Reporting bugs

Open an issue with:

- BeaverScan version (commit SHA if you built from source).
- Timberborn version that produced the save.
- The save file if you can share it (anonymized). If not, the parser error message and a description of what the save contained.
- Browser and OS.

## Security

If you find a security issue (XSS via crafted save, sandbox escape from the parser, exfiltration of save data), **do not open a public issue**. See [SECURITY.md](./SECURITY.md).

## License

By submitting a PR you agree your contribution is licensed under MIT.
