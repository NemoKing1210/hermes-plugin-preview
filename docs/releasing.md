# Release and npm publishing

Publishing is maintainer-only and must be explicitly requested; do not publish automatically or
from a tag workflow. `publishConfig.access` is `public`.

1. Ensure the working tree is clean on `main`, update the `package.json` / `package-lock.json`
   version following SemVer, and add the matching `CHANGELOG.md` entry.
2. Run all gates from the framework repository root and confirm they are green:

   ```bash
   npm test
   npm run test:python
   npm run lint
   npm run format:check
   npm run typecheck
   npm pack --dry-run
   ```

   Inspect the dry-run file list: `bin/`, `src/` (including `src/python/hermes_preview`),
   `docs/`, `skills/`, `types/`, `schemas/`, `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`,
   `SECURITY.md`, `CODE_OF_CONDUCT.md` and `LICENSE` are included; `tests/`, `examples/`, CI
   files and `__pycache__` bytecode are excluded.

3. Authenticate with `npm login` if needed, then publish with the explicit public access flag:

   ```bash
   npm publish --access public
   ```

4. Verify the release, for example
   `npm view @nemoking1210/hermes-plugin-preview@0.1.0 version`.

Do not push tags, shared branches or publish releases unless the maintainer explicitly asks.
