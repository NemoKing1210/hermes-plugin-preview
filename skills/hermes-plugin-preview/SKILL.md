---
name: hermes-plugin-preview
description: Add, configure, migrate or debug the Hermes plugin preview (dev sandbox and static GitHub Pages build) in a Hermes plugin repository. Use when editing preview/config.json, preview/preview.js, preview/static-backend.js, preview/backend.py, preview/scenarios.json, package.json preview scripts, or when a preview dev/build command fails.
---

# Hermes Plugin Preview

Use this workflow when a Hermes plugin needs a browser preview of its desktop UI. The framework
provides the shell, theme, mock `@hermes/plugin-sdk`, dev server, Python runner and static build
engine. The plugin keeps only thin preview adapters.

## Do not

- Do not copy the framework shell, theme, mock SDK, Python HTTP server or build scripts into
  `preview/`. They come from `@nemoking1210/hermes-plugin-preview`.
- Do not duplicate scenario seed records in both backend adapters; keep them in
  `preview/scenarios.json`.
- Do not patch `window.open` for export/download links; return `reply.download` / `reply.bytes`
  from the static backend.
- Do not edit `package.json`, workflows or plugin source unless the task explicitly asks for it.
- Do not publish to npm or push tags/releases unless the user explicitly asks.

## Workflow

1. **Inspect the plugin** — check `plugin.yaml` or `package.json` for the plugin id, locate the
   icon (`docs/assets/plugin-icon.png` or `desktop/assets/plugin-icon.png`), existing
   `preview/` files, the desktop routes/settings sections, and the plugin API client.
2. **Wire the package** — if not already configured:
   - add `@nemoking1210/hermes-plugin-preview` as a dev dependency;
   - add scripts `preview`: `hermes-preview dev`, `preview:open`: `hermes-preview dev --open`,
     `preview:build`: `hermes-preview build`;
   - ensure `react` and `react-dom` `^19.2.7` are available as peer/dev dependencies.
3. **Scaffold missing preview files** — run from the plugin root:
   ```bash
   npx hermes-preview init
   ```
   It creates only missing files under `preview/`: `config.json`, `preview.js`,
   `static-backend.js`, `backend.py`. With `--agents` it can also install this skill and editor
   rules into the plugin repository.
4. **Fill `preview/config.json`** — optional; defaults derive from `plugin.yaml`/`package.json`.
   Set `title`, `subtitle`, `icon`, `iconFile`, `apiBase` and `storageKey` to match the plugin.
   Keep `backend.adapter` as `preview.backend` unless the Python module lives elsewhere. Use
   `backend.command` only as an escape hatch for a non-Python process (details in
   [configuration](references/configuration.md)).
5. **Add scenario seed data** — put shared demo/empty datasets into `preview/scenarios.json` under
   `{"scenarios": {"demo": {...}, "empty": {...}}}` with ids matching `definePreview.scenarios`.
6. **Write `preview/preview.js`** — default-export `definePreview({...})` with:
   - `navigation` groups matching the plugin's views and settings sections;
   - `scenarios` (first is default);
   - `styles` (import plugin CSS as text and pass `[css]`);
   - `setup(services)` calling the plugin's `setRest(services.rest)` and wiring lifecycle hooks;
   - `render({ view, section, services })` returning the real page/settings tree;
   - `staticBackend` imported from `./static-backend.js`.
   Keep plugin components importing `@hermes/plugin-sdk`; the bundler aliases it to the mock SDK.
7. **Write `preview/static-backend.js`** — implement the browser-side backend for the static
   build with `defineStaticBackend({ version, reset, handle, migrate? })`. Route domain paths
   relative to `apiBase`, mutate `ctx.state`, throw `PreviewApiError` for structured errors, and
   use `reply.download` / `reply.bytes` for exports. Keep the route contract mirrored by the
   Python adapter.
8. **Write `preview/backend.py`** — implement `create_backend(context)` returning a
   `PreviewBackend` with `reset(scenario)` and `handle(method, path, query, body)`. Read seed
   data from `context.dataset`; return JSON-serializable payloads, `FileResponse` for downloads,
   and raise `PreviewError` for structured errors.
9. **Run and verify the preview**:
   ```bash
   npm run preview        # or npm run preview:open
   npm run preview:build
   ```
   Check every view/settings section, locale/theme switching, scenarios and reset, localStorage
   mutations, live reload, downloads, and the static build under a subpath (relative asset URLs).
10. **Keep GitHub Pages working** — each plugin owns its Pages workflow: `npm ci`, run
    `npm run preview:build`, upload `dist/preview`, deploy. `.nojekyll` is produced by the build.

## Common pitfalls

- `Preview config: icon file not found` — add `docs/assets/plugin-icon.png` or
  `desktop/assets/plugin-icon.png`, or set `iconFile` explicitly.
- `Preview config: missing preview/preview.js` — run `hermes-preview init` or create it.
- Backend never starts — a `backend.command` process must print `PORT <n>` to stdout within 15
  seconds; the Python runner is used by default.
- Static build fails — `definePreview` must reference a `staticBackend` from
  `defineStaticBackend`.
- Preview data does not persist in private mode — expected: localStorage access falls back to
  in-memory storage for the session.
- Always run the plugin's own tests and any preview checks after changes.

## References

- [Setup and commands](references/setup.md)
- [Configuration](references/configuration.md)
- [Preview and backend adapters](references/adapters.md)
- [Troubleshooting](references/troubleshooting.md)

Full framework documentation is in `node_modules/@nemoking1210/hermes-plugin-preview/docs/`
(and in the framework repository `docs/`).
