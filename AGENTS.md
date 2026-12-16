# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project overview

`@nemoking1210/hermes-plugin-preview` is a framework and CLI for previewing Hermes plugin UIs.
It provides:

- a Storybook-style browser preview shell and runtime;
- a mock of `@hermes/plugin-sdk`;
- an in-browser static backend engine for GitHub Pages builds;
- a shared stdlib-only Python dev backend runner;
- the `hermes-preview` CLI with `dev`, `build` and `init` commands.

Node.js >= 20 (ESM) and Python >= 3.11 are required. The package is MIT-licensed and maintained
by [NemoKing1210](https://github.com/NemoKing1210).

## Commands

Run all commands from the repository root:

```bash
npm ci                 # install dependencies
npm test               # Node test suite (recursive node:test runner)
npm run test:python    # pytest suite for src/python/hermes_preview
npm run lint           # ESLint
npm run format         # write Prettier formatting
npm run format:check   # verify Prettier formatting
npm run typecheck      # verify types/index.d.ts and tests/types fixture
npm pack --dry-run     # inspect published package contents
```

Exercise the CLI against the fixture plugin from `examples/sample-plugin/`:

```bash
node ../../bin/hermes-preview.mjs dev --open
node ../../bin/hermes-preview.mjs build
node ../../bin/hermes-preview.mjs init
```

All gates (`npm test`, `npm run test:python`, `npm run lint`, `npm run format:check`,
`npm run typecheck`) must pass before considering a change complete.

## Repository layout

See [docs/architecture.md](docs/architecture.md) for the full module map and dependency rules.

- `bin/hermes-preview.mjs` — thin CLI executable delegating to `src/cli/run.mjs`.
- `src/browser/` — browser runtime grouped by feature:
  `core/` (primitives, atoms, hooks), `runtime/` (services, rest adapters, open interception),
  `sdk/` (mock `@hermes/plugin-sdk`), `shell/` (preview chrome + preferences + CSS),
  `static/` (static backend contract, engine, downloads), `styles/` (theme/base CSS).
- `src/cli/` — Node CLI grouped by layer:
  `commands/` (dev, build, init), `dev/` (server internals, HTTP, backend process),
  `framework/` (paths, assets, esbuild bundling, page HTML), `project/` (manifest, config,
  templates), plus `run.mjs` and `args.mjs`.
- `src/python/hermes_preview/` — stdlib-only Python runner (`adapter.py`, `errors.py`,
  `responses.py`, `loader.py`, `server.py`, `__main__.py`).
- `tests/browser/`, `tests/cli/`, `tests/repo/`, `tests/python/` — tests mirror the source layers.
- `types/index.d.ts` — TypeScript declarations for the public browser API; keep in sync with
  `src/browser/index.js`. `schemas/` contains JSON Schemas for preview config and scenarios.
- `skills/hermes-plugin-preview/` — the bundled agent skill and editor rule templates installed
  into plugin repositories by `hermes-preview init --agents`. Keep it in sync with public
  contracts and `docs/`.
- `docs/` — user documentation; keep it in sync with public contracts.
- `examples/sample-plugin/` — fixture plugin used by tests and docs.

## Coding guidelines

### JavaScript

- ESM only (`import`/`export`), target Node >= 20.
- Prettier config: no semicolons, single quotes, print width 100, `trailingComma: "es5"`.
- Keep browser code free of Node/CLI imports; browser modules may depend only on React and other
  browser modules.
- Keep the public exports from `src/browser/index.js` stable. Internal paths are private, but
  `runtime/runtime.js`, `sdk/index.js` and `static/engine.js` intentionally re-export helpers.
- Keep CLI dependencies directional: `commands/` → `dev/`, `framework/`, `project/`; shared
  config/paths modules must not import commands.
- Prefer small focused modules over adding logic to large files. In `sdk/`, put simple controls in
  `primitives.js` and context/portal components in `overlays.js`.
- Framework stylesheets/assets are declared once in `src/cli/framework/assets.mjs`; do not
  duplicate route/copy lists in `dev` and `build`.

### Python

- Python >= 3.11, stdlib only for `src/python/hermes_preview/`.
- Keep `BackendContext`, `PreviewBackend`, `PreviewError`, `FileResponse` and the documented
  import paths (`hermes_preview.adapter`, `.errors`, `.responses`) compatible.
- Use type hints and `from __future__ import annotations`.

### Tests and docs

- Add or update tests for every behavior change. Use temporary directories for CLI/file-system
  tests and clean them up.
- Existing tests read some source files directly (for example `runtime/runtime.js`,
  `shell/shell.js`, `shell/shell.css`, `styles/preview.css`) and assert patterns or docs content.
  Update those tests when moving/renaming files or changing documented strings.
- Keep `README.md`, `docs/`, `skills/hermes-plugin-preview/`, `types/`, `schemas/`,
  `CHANGELOG.md` and relevant tests aligned when changing public APIs, CLI flags, configuration or
  the plugin contract.
- `CHANGELOG.md` follows Keep a Changelog; add entries under `[Unreleased]`.

## Public contract reminders

- Plugins keep only `preview/config.json`, `preview/preview.js`, `preview/static-backend.js`,
  `preview/backend.py` and optional `preview/scenarios.json`; never copy shell/SDK/server code
  into plugins.
- `definePreview`, `defineStaticBackend`, `PreviewApiError`, `reply`, `createStaticEngine` and
  the `backend.command` protocol are public APIs.
- `hermes-preview build` output uses relative `./` URLs and includes `.nojekyll` for GitHub Pages.
- `backend.command` processes receive `--data-dir <dir> --port 0 --scenario <id> --prefix <apiBase>`
  and must print `PORT <n>` to stdout within 15 seconds.

## Git and releases

- Do not commit generated caches or build output: `node_modules/`, `dist/`, `.preview-data/`,
  `preview/.build/`, `__pycache__/`, `.pytest_cache/` are ignored.
- Never commit `superpowers` working folders (`.superpowers/`, `docs/superpowers/`).
- Publishing to npm is maintainer-only and requires an explicit request; follow
  [docs/releasing.md](docs/releasing.md) and never publish from a tag workflow.
- Do not push tags or publish releases unless explicitly asked.
- Use Conventional Commit style messages (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
