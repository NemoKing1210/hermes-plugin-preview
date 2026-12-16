# Contributing to Hermes Plugin Preview

Thanks for your interest in improving the framework! Bug reports, documentation fixes, tests and
feature proposals are all welcome.

Please note that this project follows a [Code of Conduct](./CODE_OF_CONDUCT.md). By
participating, you agree to uphold it.

## Getting started

1. Fork the repository and clone your fork.
2. Install dependencies and make sure the baseline is green:

   ```bash
   npm ci
   npm test
   npm run test:python
   npm run lint
   npm run format:check
   npm run typecheck
   ```

   Requirements: Node.js >= 20 and Python >= 3.11. Python needs `pytest` for `test:python`
   (`python -m pip install pytest`).

## Project layout

See [docs/architecture.md](./docs/architecture.md) for the module map and dependency rules.

| Path                         | Contents                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------ |
| `bin/`                       | Thin `hermes-preview` executable entry (delegates to `src/cli/run.mjs`)                          |
| `src/browser/`               | Browser runtime grouped by feature (`core/`, `runtime/`, `sdk/`, `shell/`, `static/`, `styles/`) |
| `src/cli/`                   | CLI grouped by layer (`commands/`, `dev/`, `framework/`, `project/`)                             |
| `src/python/hermes_preview/` | Stdlib-only Python dev backend runner, adapter loader and base classes                           |
| `tests/browser/`             | Browser runtime, shell, SDK, preferences and static engine tests                                 |
| `tests/cli/`                 | CLI commands, config, bundler and dev server tests                                               |
| `tests/repo/`                | Package metadata, docs, schema, type declaration and CI checks                                   |
| `tests/python/`              | Python runner tests (`pytest`)                                                                   |
| `examples/sample-plugin/`    | Fixture plugin used by integration tests and documentation                                       |
| `skills/`                    | Bundled agent skill (`hermes-plugin-preview`) and editor rule templates                          |
| `types/`                     | TypeScript declarations for the public browser API                                               |
| `schemas/`                   | JSON Schemas for `preview/config.json` and `preview/scenarios.json`                              |
| `docs/`                      | User-facing reference and architecture documentation linked from the README                      |
| `scripts/`                   | Repository helper scripts (JS test runner)                                                       |

## Development workflow

- Run the JS suite with `npm test` and the Python suite with `npm run test:python`.
- Lint with `npm run lint` and format with `npm run format` (check with `npm run format:check`).
- To exercise the CLI manually, run it from `examples/sample-plugin/`:

  ```bash
  node ../../bin/hermes-preview.mjs dev --open
  ```

  Generated `preview/.build/` and `.preview-data/` directories are ignored by git, ESLint and
  Prettier.

## Coding guidelines

- Use ESM (`import`/`export`) for JavaScript. Prettier config: no semicolons, single quotes,
  print width 100, trailing commas where ES5 allows.
- Keep shared framework code in `src/`; plugin-specific fixtures belong in
  `examples/sample-plugin/`.
- The Python runner and adapter base classes must stay stdlib-only and support Python >= 3.11.
- Add or update tests for behavior changes. Integration tests that touch the CLI or file system
  should use temporary directories.
- Update documentation (`README.md`, `docs/`, `CHANGELOG.md`) when changing the public contract,
  CLI flags or configuration.
- Keep `CHANGELOG.md` in [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## Submitting changes

1. Create a topic branch from `main`.
2. Make focused commits with clear messages (Conventional Commit style such as `feat:`, `fix:`,
   `docs:`, `test:`, `chore:` is appreciated).
3. Ensure all gates pass locally: `npm test`, `npm run test:python`, `npm run lint`,
   `npm run format:check`.
4. Open a pull request describing the motivation, the change and how it was verified. Link
   related issues.
5. Be responsive to review feedback. Maintainers may request additional tests or docs before
   merging.

## Reporting issues

- Use the GitHub issue templates for bug reports and feature requests.
- For security vulnerabilities, follow [SECURITY.md](./SECURITY.md) instead of opening a public
  issue.
- For usage questions, see [SUPPORT.md](./SUPPORT.md).

## License

By contributing, you agree that your contributions are licensed under the [MIT License](./LICENSE).
