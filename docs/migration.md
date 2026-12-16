# Migration guide from a copied preview

Earlier plugins copied the shell, styles, SDK, server and static API into their `preview/`
folder. To migrate a plugin to `@nemoking1210/hermes-plugin-preview`:

1. Add `@nemoking1210/hermes-plugin-preview` as a dev dependency and point the plugin scripts at
   the CLI: `preview`: `hermes-preview dev`, `preview:open`: `hermes-preview dev --open`,
   `preview:build`: `hermes-preview build`. Remove framework-provided `@vscode/codicons` from the
   plugin's dependencies (keep `esbuild` only if the production bundle still uses it).
2. Delete the copied shared files: `preview/sdk.js`, `preview/shell.js`, `preview/shell.css`,
   `preview/styles.css`, `preview/state.js`, `preview/lib/preferences.js`,
   `scripts/preview.mjs`, `scripts/build-preview.mjs`, and `preview/main.js` after moving its
   plugin-specific wiring into `preview/preview.js`. Keep only `config.json`, `preview/preview.js`,
   `preview/static-backend.js`, `preview/backend.py`, optional `scenarios.json` and a short
   plugin-specific `preview/README.md` linking to this repository's README.
3. In `preview/preview.js`, replace the old shell wiring with `export default definePreview({...})`:
   move navigation/scenarios/styles into the definition, move API/style wiring into
   `setup(services)` (calling the plugin's own `setRest`, style injection, etc.), and return the
   plugin's page or settings tree from `render({ view, section, services })`. Import plugin CSS
   as text and pass it via `styles`.
4. Move domain route logic from the old `preview/static-api.js` into `defineStaticBackend` in
   `preview/static-backend.js` (`reset(scenario, ctx)` and `handle(ctx)`), replacing shared
   routing/state plumbing with the engine's `ctx.state`, `ctx.reply`, `PreviewApiError` and the
   `{ version, scenario, state }` envelope/migration. Keep `staticBackend` referenced from
   `definePreview`.
5. Move domain route logic from the old `preview/api.py` into `preview/backend.py` using
   `create_backend(context)`, `PreviewBackend`, `PreviewError` and `FileResponse`. Move shared
   scenario seed records into `preview/scenarios.json` and consume `context.dataset`.
6. Keep plugin-specific backend tests pointed at the new adapters. Shared tests for preferences,
   theme parity, shell behavior and Codicon serving live in this framework repository.
7. Keep the plugin's Pages workflow calling `npm run preview:build`, then verify parity: all
   views, settings sections, locales, themes, scenarios, localStorage mutations, scenario reset,
   live reload, downloads, and the static build under a subpath. Bump the plugin version and
   update its changelog according to that repository's rules.
