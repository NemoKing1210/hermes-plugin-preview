# Changelog

All notable changes to `@nemoking1210/hermes-plugin-preview` are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
Semantic Versioning.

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
