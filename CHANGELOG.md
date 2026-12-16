# Changelog

All notable changes to `@nemoking1210/hermes-plugin-preview` are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
Semantic Versioning.

## [Unreleased]

### Added

- Dev server watch support: edits to `preview/config.json` and `preview/scenarios.json` rebuild the
  bundle and reload the browser; edits to the Python backend adapter restart the backend; an
  unexpectedly exited backend is restarted automatically with clear console errors and bounded
  backoff.
- `hermes-preview dev --verbose` logging for proxied API requests, backend listening/restart
  details and preview reload events.
- TypeScript declarations in `types/index.d.ts` (with `types` and conditional `exports` in
  `package.json`, plus `npm run typecheck` and a CI step).
- JSON Schemas for `preview/config.json` and `preview/scenarios.json` under `schemas/`; `init`
  templates now include the config `$schema` reference.

### Changed

- Refactored the codebase into focused modules without changing public APIs: browser runtime
  helpers moved to `src/browser/services/`, `rest.js` and `open-interception.js`; SDK split into
  `icons.js`, `i18n.js`, `query.js`, `host.js`, `hooks.js` and `utils.js` with `sdk.js` as facade;
  static backend contract split into `static-backend.js`; shell controls moved to
  `shell-controls.js`; CLI split into `run.mjs`, `dev-handler.mjs`, `http.mjs`, `manifest.mjs`,
  `templates.mjs`, `paths.mjs` and a shared asset manifest; Python adapter loading moved to
  `loader.py`.
- Added `docs/architecture.md` and linked it from the README, CONTRIBUTING and SUPPORT docs.
- Added `AGENTS.md` and `CLAUDE.md` with repository guidance for AI coding agents.
- Added a bundled `hermes-plugin-preview` agent skill under `skills/` (workflow checklist,
  references, and Cursor/Copilot rule templates) and `hermes-preview init --agents` to scaffold
  `.claude/skills/hermes-plugin-preview/`, `.cursor/rules/hermes-plugin-preview.mdc` and
  `.github/instructions/hermes-plugin-preview.instructions.md` into a plugin non-destructively.
- Added `docs/ai-agents.md` and included `skills/` in the published package.
- Reorganized files into layer/feature subfolders: browser modules under `core/`, `runtime/`
  (with `services/`), `sdk/`, `shell/`, `static/` and `styles/`; CLI modules under `commands/`,
  `dev/`, `framework/` and `project/`; tests mirror the layout in `tests/browser/`,
  `tests/cli/`, `tests/repo/` and `tests/python/`. Public package exports are unchanged.

- Restructured the README into a concise overview and moved the detailed reference into
  `docs/` (`browser-api.md`, `configuration.md`, `python-backend.md`, `cli.md`, `migration.md`,
  `releasing.md`).
- Added contributor and community documentation: `CONTRIBUTING.md`, `SECURITY.md`,
  `CODE_OF_CONDUCT.md`, `SUPPORT.md`, issue templates and a pull request template.
- Added `.editorconfig`, `.gitattributes`, package keywords/homepage/bugs metadata and included
  docs and community files in the published package.

## [0.1.0] - 2026-12-16

### Added

- Initial public release of the Hermes plugin preview framework and CLI.
- `hermes-preview dev`, `hermes-preview build` and `hermes-preview init` commands with shared
  argument parsing, config/dataset loading, esbuild dev server with live reload and API proxy,
  static GitHub Pages build, and scoped scaffolding.
- Browser runtime entry and Storybook-style shell with themes, 14 locales, scenarios, viewport
  presets, zoom, keyboard shortcuts and persisted URL/localStorage preferences.
- Hermes `nous` light/dark theme tokens, comprehensive `@hermes/plugin-sdk` mock primitives and
  Codicon font icon support.
- Static backend engine with `defineStaticBackend`, `PreviewApiError`, `reply` download/bytes/
  status responses, localStorage state envelope with versioned migration, and scenario reset.
- Shared Python 3.11+ dev backend runner (`python -m hermes_preview`) with prefix stripping,
  JSON parsing, structured errors, `FileResponse` downloads and `create_backend(context)`
  adapter contract.
- Sample fixture plugin, Node and Python test suites, ESLint/Prettier gates and CI workflow
  covering Node 20/22 and Python 3.11/3.13.
