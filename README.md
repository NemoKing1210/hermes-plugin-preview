# @nemoking1210/hermes-plugin-preview

Framework and CLI for previewing Hermes plugin UIs. It provides a Storybook-style preview shell,
a mock of `@hermes/plugin-sdk`, a static in-browser backend engine and a shared Python dev
backend runner, so a plugin only keeps a thin preview adapter instead of copying shell, theme,
SDK and server code.

- Package: `@nemoking1210/hermes-plugin-preview` (MIT, author/maintainer
  [NemoKing1210](https://github.com/NemoKing1210))
- CLI binary: `hermes-preview` (`dev`, `build`, `init`)
- Runtime: Node.js >= 20 (ESM), Python >= 3.11 for the default dev backend
- Peer dependencies: `react` and `react-dom` (^19.2.7)
- Bundled dependencies: `@vscode/codicons` (Codicon font icons) and `esbuild` (bundling)

The dev workflow runs the real Python backend through a local HTTP server with live reload. The
static workflow builds a fully self-contained bundle that runs entirely in the browser (with a
JavaScript static backend) and can be deployed to GitHub Pages.

## Quick start for a new plugin

Install the framework as a dev dependency and add the preview scripts to the plugin
`package.json`:

```bash
npm install --save-dev @nemoking1210/hermes-plugin-preview
```

```json
{
  "scripts": {
    "preview": "hermes-preview dev",
    "preview:open": "hermes-preview dev --open",
    "preview:build": "hermes-preview build"
  },
  "devDependencies": {
    "@nemoking1210/hermes-plugin-preview": "^0.1.0"
  }
}
```

The plugin should also provide `react` and `react-dom` (`^19.2.7`) as peer dependencies (or dev
dependencies used by its desktop bundle).

Scaffold missing preview files from the plugin root with:

```bash
npx hermes-preview init
```

Then run `npm run preview` (or `npm run preview:open`). A minimal plugin keeps only these files
under `preview/`:

```text
preview/
  config.json          # identity, defaults and optional backend.command escape hatch
  preview.js           # definePreview({...}) wiring navigation, scenarios, render, setup
  static-backend.js    # defineStaticBackend({...}) domain routes for the static build
  backend.py           # create_backend(context) domain routes for the dev Python runner
  scenarios.json       # optional shared scenario seed data (optional)
```

Shared shell, theme, SDK, Python HTTP server and build tooling live in this framework. Do not
copy them into the plugin.

## Plugin contract and API reference

Import browser helpers from `@nemoking1210/hermes-plugin-preview` (the `/browser` subpath is an
alias). During preview bundling, `@hermes/plugin-sdk` is aliased to the framework's mock SDK, so
plugin components can keep importing `@hermes/plugin-sdk` while being previewed.

### `definePreview(definition)`

Default export of `preview/preview.js`. Validates and freezes the preview definition.

| Field           | Required | Description                                                                                                                                                                                                                      |
| --------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `navigation`    | yes      | Non-empty array of navigation groups: `{ id, label, nested?, items: [{ id, label, view, section, icon? }] }`. `view` is normally `page` or `settings`.                                                                           |
| `scenarios`     | yes      | Non-empty array of `{ id, label, description? }` entries with unique non-empty string ids. The first scenario is the default.                                                                                                    |
| `render`        | yes      | `render({ view, section, services }) => ReactNode`. Returns the plugin's page or settings tree for the active route. `services` is the same service object passed to `setup`.                                                    |
| `locales`       | no       | Array of `[id, label]` pairs. Defaults to the 14 Hermes locales: `en`, `ru`, `uk`, `es`, `pt`, `de`, `fr`, `it`, `tr`, `zh`, `zh-hant`, `ja`, `ko`, `ar`.                                                                        |
| `styles`        | no       | Array of CSS strings injected into the document head. With esbuild's CSS text loader, import a stylesheet (`import css from './styles.css'`) and pass `styles: [css]`.                                                           |
| `i18n`          | no       | Translation catalogs keyed by locale id with nested objects. Lookups fall back to `en`, then to the key itself.                                                                                                                  |
| `setup`         | no       | `setup(services) => hooks`. Runs once when the preview mounts. Return lifecycle hooks (see below). Defaults to `() => ({})`.                                                                                                     |
| `sdk`           | no       | Object forwarded to `configureSdk` after `i18n` bundles: `{ host?, icons?, bundles? }` to override mock host methods (`notify`, `navigate`, `openExternal`), add custom SVG icons (`{ Name: [pathD, ...] }`) or replace bundles. |
| `staticBackend` | no       | Backend created with `defineStaticBackend` (or `null`). Required by `hermes-preview build`.                                                                                                                                      |

### Services and lifecycle hooks

`setup(services)` receives (and `render` can use) these services:

| Service       | Shape and behavior                                                                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rest`        | `rest(path, { method, body }?) => Promise<unknown>`. Dev mode fetches `<apiBase><path>` and sends JSON bodies; non-2xx responses reject with `code`, `params` and `detail`. Static mode delegates to the static backend engine. |
| `host`        | `{ notify({ kind, message }), navigate(path), openExternal(url) }`. `notify` shows a shell toast, `navigate` switches the preview/plugin settings route, `openExternal` opens a new tab.                                        |
| `icons`       | Shared SVG icon components (for example `icons.Layers3`, `icons.Settings`, `icons.Calendar`).                                                                                                                                   |
| `queryClient` | `{ invalidateQueries({ queryKey? }), setQueryData(key, updater) }` used by the mock SDK `useQuery`.                                                                                                                             |
| `config`      | Resolved preview config (`title`, `subtitle`, `icon`, `apiBase`, `storageKey`, `backend`, ...).                                                                                                                                 |
| `storage`     | Safe wrapper `{ getItem, setItem, removeItem }` around browser `localStorage`; reads return `null` and writes are best-effort when storage is unavailable.                                                                      |
| `clipboard`   | `{ writeText(text) }` using the async Clipboard API when available, with a textarea fallback.                                                                                                                                   |
| `timers`      | `{ setInterval(fn, ms) => cancel }` returning a cancel function.                                                                                                                                                                |
| `os`          | `{ openExternal(url), writeClipboard(text) }` convenience aliases.                                                                                                                                                              |
| `styles`      | `{ inject(css) => dispose }` injects additional CSS into the document head.                                                                                                                                                     |

`setup` may return lifecycle hooks. Each hook is called with the event payload followed by
`services`, and may be async:

- `onLocaleChange(locale, services)`
- `onRouteChange(route, services)` where `route` is `{ view, section }`
- `onScenarioChange(scenario, services)`

Minimal example:

```js
import { jsx } from 'react/jsx-runtime'
import { definePreview, icons } from '@nemoking1210/hermes-plugin-preview'
import { setRest } from '../desktop/src/api.js'
import { App } from '../desktop/src/pages/App.js'
import pluginStyles from '../desktop/src/styles.css'
import staticBackend from './static-backend.js'

export default definePreview({
  navigation: [
    {
      id: 'views',
      label: 'Views',
      items: [
        { id: 'items', label: 'Items', view: 'page', section: 'general', icon: icons.Layers3 },
      ],
    },
    {
      id: 'settings',
      label: 'Settings',
      nested: true,
      items: [{ id: 'settings', label: 'General', view: 'settings', section: 'general' }],
    },
  ],
  scenarios: [
    { id: 'demo', label: 'Demo' },
    { id: 'empty', label: 'Empty' },
  ],
  styles: [pluginStyles],
  staticBackend,
  setup(services) {
    setRest(services.rest)
    return {
      onLocaleChange(locale) {
        services.storage.setItem('last-locale', locale)
      },
    }
  },
  render({ view, section, services }) {
    if (view === 'settings') return jsx(SettingsPage, { section: section || 'general', services })
    return jsx(App, { services })
  },
})
```

### `defineStaticBackend(definition)`

Defines the browser-side backend used by the static build (and available as an optional adapter
for tests). The framework owns routing, persistence, scenario reset, error normalization and
downloads.

| Option    | Default | Description                                                                                           |
| --------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `version` | `1`     | Positive number identifying the persisted state schema.                                               |
| `reset`   | none    | Required. `reset(scenario, ctx) => state` (may be async). Seeds initial state for a scenario.         |
| `handle`  | none    | Required. `handle(ctx) => payload` (may be async). Handles one API request.                           |
| `migrate` | `null`  | Optional `migrate(state, fromVersion) => newState` (may be async). Used when stored version is older. |

`reset` context (`ctx`): `{ dataset, scenario, reply, error(code, options), helpers }` where
`helpers` is `{ clone(value), now() }` and `error()` creates a `PreviewApiError`.

`handle` context (`ctx`): the same plus `{ method, path, query, body, state }`:

- `method`: uppercase HTTP method (`GET`, `POST`, ...)
- `path`: request path relative to `apiBase`, without query string
- `query`: `URLSearchParams`
- `body`: parsed JSON body from `rest(path, { method, body })` (or `undefined`)
- `state`: current mutable state. Mutate it or assign `ctx.state = nextState`; on success the
  engine commits a clone and persists it. If `handle` throws, state rolls back to the snapshot.

Return a JSON-serializable payload, one of the `reply` constructors below, or throw
`PreviewApiError`. Non-`PreviewApiError` exceptions are normalized to code `unknown`, status 500.

```js
import { PreviewApiError, defineStaticBackend, reply } from '@nemoking1210/hermes-plugin-preview'

export default defineStaticBackend({
  version: 1,
  reset(scenario, ctx) {
    const scenarios = ctx.dataset.scenarios || {}
    return ctx.helpers.clone(scenarios[scenario] || { items: [] })
  },
  handle(ctx) {
    const { method, path, query, body, state, scenario } = ctx
    if (method === 'GET' && path === '/items') return { items: state.items }
    if (method === 'POST' && path === '/items') {
      if (!body || typeof body.name !== 'string' || !body.name.trim()) {
        throw new PreviewApiError('bad_request', {
          status: 400,
          params: { field: 'name' },
          detail: 'Name required',
        })
      }
      state.items.push({ id: state.items.length + 1, name: body.name.trim() })
      return { items: state.items }
    }
    if (method === 'GET' && path === '/export') {
      return reply.download(
        'items.json',
        'application/json',
        JSON.stringify({ items: state.items }, null, 2)
      )
    }
    if (method === 'GET' && path === '/health') return { ok: true, scenario }
    throw new PreviewApiError('not_found', { status: 404 })
  },
})
```

#### `PreviewApiError(code, options?)`

`code` is a stable string error code. Options: `status` (default `400`), `params` (default `{}`)
and `detail` (default `null`). The engine serializes it as `{ code, params, detail }` with the
HTTP-like status and exposes it on rejected `rest()` calls.

#### `reply`

Tagged response constructors returned from `handle`:

- `reply.download(filename, contentType, content)` — trigger a browser file download.
- `reply.bytes(contentType, content, filename = 'download')` — binary/content download.
- `reply.status(status, body, headers = {})` — for `status < 400` the engine returns `body`; for
  `status >= 400` it throws `PreviewApiError` using `body.code` (default `request_failed`),
  `body.params` and `body.detail`.

The static engine owns the actual browser download via a Blob link; plugin code must not patch
`window.open` for exports.

#### State envelope and migration

State is persisted in `localStorage` under `<storageKey>-backend` as:

```json
{ "version": 1, "scenario": "demo", "state": { "items": [] } }
```

On load the engine:

- resets to the first declared scenario when storage is missing, corrupt, malformed, or the stored
  scenario is not in the plugin's `scenarios` list;
- resets when the stored `version` is newer than `backend.version`;
- calls `migrate(state, storedVersion)` when the stored version is older and `migrate` is defined,
  persists the migrated state at the current version, and resets if migration throws or is absent;
- keeps the stored scenario and state when versions match;
- falls back to in-memory storage when `localStorage` is blocked or full.

#### `createStaticEngine(options)` (advanced)

Low-level engine used by the runtime and tests. Options: `{ backend, config, dataset, scenarios,
storage, download, now }`. Returns `{ state(), reset(scenario), request(path, opts) }`. Most
plugins only need `defineStaticBackend`.

### Static backend vs loopback interception

In static mode, `window.open` is wrapped so same-origin URLs under `apiBase` are routed to the
static engine as a `GET` request instead of navigating away (useful for export links). The
returned value is `null` for intercepted calls; unrelated URLs delegate to the original
`window.open`.

### `config.json` fields and defaults

`preview/config.json` is optional; every field has a default derived from the plugin manifest.
The plugin id is read from `plugin.yaml` (`name`) or `package.json` (`name`).

| Field        | Default                                                              | Purpose                                                                                                    |
| ------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `title`      | plugin id                                                            | Shell/page title.                                                                                          |
| `subtitle`   | `Preview sandbox`                                                    | Second line of the document/browser title (`<title> · <subtitle>`).                                        |
| `icon`       | `./<basename(iconFile)>`                                             | Icon URL/path used in the preview page.                                                                    |
| `iconFile`   | `docs/assets/plugin-icon.png`, then `desktop/assets/plugin-icon.png` | Relative path to an existing icon file. If neither default exists, configuration fails with a clear error. |
| `apiBase`    | `/api/plugins/<pluginId>`                                            | API prefix proxied in dev and stripped in the static engine.                                               |
| `storageKey` | `<pluginId>-preview`                                                 | Shell preference key; backend state is stored at `<storageKey>-backend`.                                   |
| `backend`    | `{ adapter: "preview.backend", command: null }`                      | Optional backend selection/escape hatch (see below).                                                       |

`backend` object:

- `adapter` — Python module name loaded by the dev runner; defaults to `preview.backend`
  (`preview/backend.py`).
- `command` — escape hatch: a non-empty array of strings forming the argv of a custom backend
  process. The CLI appends `--data-dir <dir> --port 0 --scenario <id> --prefix <apiBase>`. The
  process must print `PORT <n>` to stdout once listening (within 15 seconds) and then serve the
  same request contract as the Python runner. When the command is `node -e ...`/`--eval`/`-p`/
  `--print`, the CLI inserts a `--` separator before the appended arguments. The process runs with
  the plugin root as its working directory and the framework Python source directory on
  `PYTHONPATH`.

Example:

```json
{
  "title": "Sample Plugin",
  "subtitle": "Preview sandbox",
  "icon": "./plugin-icon.png",
  "iconFile": "docs/assets/plugin-icon.png",
  "apiBase": "/api/plugins/sample-plugin",
  "storageKey": "sample-plugin-preview",
  "backend": {
    "adapter": "preview.backend",
    "command": null
  }
}
```

### `preview/scenarios.json` format

Seed data is shared between the dev Python adapter and the static browser engine. The file is
optional; when absent the dataset is `{ "scenarios": {} }`. If present it must be a JSON object
with a `scenarios` object keyed by scenario id (matching ids declared in `definePreview`):

```json
{
  "scenarios": {
    "demo": {
      "items": [
        { "id": 1, "name": "Alpha" },
        { "id": 2, "name": "Beta" }
      ]
    },
    "empty": { "items": [] }
  }
}
```

The framework loads and parses this file and passes it to adapters as `ctx.dataset` (JS) or
`context.dataset` (Python). The framework never interprets domain content; adapters map a
scenario id to their domain state and should not duplicate seed records in code.

## Python adapter contract

`preview/backend.py` (or the module named by `backend.adapter`) must export:

```python
def create_backend(context: BackendContext) -> PreviewBackend:
    ...
```

`create_backend` receives an immutable `BackendContext` dataclass:

| Field         | Type   | Description                                                                            |
| ------------- | ------ | -------------------------------------------------------------------------------------- |
| `plugin_root` | `Path` | Absolute plugin root. Plugin root and `plugin_root/dashboard` are added to `sys.path`. |
| `preview_dir` | `Path` | Absolute `preview/` directory.                                                         |
| `data_dir`    | `Path` | Absolute persistent data directory (`.preview-data/` for dev).                         |
| `prefix`      | `str`  | `apiBase` prefix (for example `/api/plugins/sample-plugin`).                           |
| `dataset`     | `dict` | Parsed `preview/scenarios.json`, default `{"scenarios": {}}`.                          |

The returned backend implements `PreviewBackend` (subclass it or provide the same methods):

- `reset(scenario: str) -> str | None` — seed state for `scenario`. Return a canonical scenario
  id to tell the runner which scenario is active, or `None`/empty to keep the requested id.
- `handle(method: str, path: str, query: dict[str, list[str]], body: object) -> object` — handle
  one request. `path` is relative to `prefix` with the prefix already stripped. Return a
  JSON-serializable value or a `FileResponse`; raise `PreviewError` for structured errors.

Importable classes from `hermes_preview` (also from submodules
`hermes_preview.adapter`, `.errors`, `.responses`):

- `BackendContext` — context dataclass above.
- `PreviewBackend` — base class with `reset` and `handle`.
- `PreviewError(code, status=400, params=None, detail=None)` — becomes a JSON HTTP response
  `{ "code": code, "params": params or {}, "detail": detail }` with `status`.
- `FileResponse(content, content_type, filename)` — sends the content (str is UTF-8 encoded) as an
  attachment with `Content-Disposition: attachment; filename="..."`.

Any exception object exposing an integer `status` attribute and a `to_payload()` method returning
a dict is also serialized as a structured error. Invalid JSON request bodies become
`PreviewError("bad_request", status=400)`; unexpected exceptions become
`{ "code": "unknown", "params": {}, "detail": null }` with status 500.

```python
from typing import Any
from hermes_preview.adapter import BackendContext, PreviewBackend
from hermes_preview.errors import PreviewError
from hermes_preview.responses import FileResponse


class PluginBackend(PreviewBackend):
    def __init__(self, context: BackendContext) -> None:
        self.context = context
        self.scenario = "demo"
        self.items: list[dict[str, Any]] = []

    def reset(self, scenario: str) -> str:
        scenarios = self.context.dataset.get("scenarios", {})
        seed = scenarios.get(scenario) or scenarios.get("demo") or {}
        self.items = [dict(item) for item in seed.get("items", [])]
        self.scenario = scenario if scenario in scenarios else "demo"
        return self.scenario

    def handle(self, method: str, path: str, query: dict[str, list[str]], body: object) -> object:
        if method == "GET" and path == "/items":
            return {"items": self.items}
        if method == "GET" and path == "/health":
            return {"ok": True, "scenario": self.scenario}
        if method == "GET" and path == "/export":
            return FileResponse(
                content='{"items": []}',
                content_type="application/json",
                filename="items.json",
            )
        raise PreviewError("not_found", status=404)


def create_backend(context: BackendContext) -> PluginBackend:
    return PluginBackend(context)
```

### Python runner CLI

The dev server spawns `python -m hermes_preview` with (also runnable directly):

```text
python -m hermes_preview --plugin-root <dir> --preview-dir <dir> --adapter preview.backend \
  --data-dir <dir> --port <n> --scenario <demo> --prefix <apiBase>
```

Flags: `--plugin-root` (required), `--preview-dir` (default `<plugin-root>/preview`),
`--adapter` (default `preview.backend`), `--data-dir` (required, created if missing), `--port`
(default `0` ephemeral), `--scenario` (default `demo`), `--prefix` (required). The runner adds
the plugin root and plugin `dashboard/` to `sys.path`, imports the adapter module (falling back to
loading adapter files directly from the preview directory or plugin root when import is
shadowed), calls `create_backend`,
resets the initial scenario, starts a threaded stdlib HTTP server bound to `127.0.0.1`, and prints
`PORT <n>` on stdout. It is stdlib-only and requires Python >= 3.11.

The runner strips `--prefix` before calling `handle`, parses query strings as
`dict[str, list[str]]`, parses JSON bodies for `POST`/`PUT`/`PATCH`/`DELETE`, and serves
`GET /__preview/ping`, `GET /__preview/state` (`{ "scenario": ... }`) and
`POST /__preview/reset` (scenario from JSON body/query, calls `reset`, returns
`{ "ok": true, "scenario": ... }`). `OPTIONS` requests return 204 with permissive CORS headers.

## CLI reference

Run commands from the plugin root (`process.cwd()` is the plugin root).

### `hermes-preview dev [--open] [--port N] [--scenario id]`

Starts the local development preview:

- loads `preview/config.json` and `preview/scenarios.json`;
- bundles `preview/preview.js` with esbuild in watch mode to `preview/.build/preview.js`
  (aliasing `@hermes/plugin-sdk` to the mock SDK and CSS imports to text);
- starts the Python backend module (`preview.backend` by default) or `backend.command` with
  data in `.preview-data/`, and proxies `apiBase` and `/__preview/*` to it;
- serves the shell page, bundle, framework CSS, Codicon font assets and plugin icon, and reloads
  the browser over Server-Sent Events (`/__preview/events`) when the bundle rebuilds.

Flags: `--open` opens the default browser; `--port N` sets the starting port (default `4173`;
the server tries the next free port up to 20 above it, and `--port 0` picks an ephemeral port);
`--scenario id` selects the initial scenario (default `demo`). The Python executable is `python`
on Windows and `python3` elsewhere unless the `PYTHON` environment variable is set.

### `hermes-preview build`

Builds the static preview into `dist/preview/` (the directory is recreated). Output:

- `preview.js` — minified ESM bundle including the plugin entry, static backend and dataset;
- `preview.css`, `shell.css`, `codicon.css`, `codicon.ttf`, and the configured plugin icon;
- `index.html` with relative `./` asset URLs;
- `.nojekyll`.

### `hermes-preview init`

Creates missing files under `preview/`: `config.json`, `preview.js`, `static-backend.js` and
`backend.py`. Existing files are skipped and never overwritten, and the command prints which
files were created or skipped. It does not edit `package.json`, workflows or plugin code.

### Common flags and errors

`hermes-preview --help` / `-h` and running with no arguments print the usage help and exit 0.
Unknown commands, unknown options and invalid option values print an error and exit 1.

### `backend.command` escape hatch

If a plugin needs a non-standard dev backend, set `backend.command` in `preview/config.json` to
an argv array. The CLI spawns it with appended arguments
`--data-dir <dir> --port 0 --scenario <id> --prefix <apiBase>`. The process must print
`PORT <n>` to stdout once listening (within 15 seconds) and then accept the same proxied requests
as the Python runner. Use this only when the Python adapter is not sufficient; the static build
still requires a `defineStaticBackend` adapter.

## Static build and GitHub Pages behavior

`hermes-preview build` replaces the HTTP backend and loopback with the browser static engine:

- All generated asset URLs are relative (`./preview.js`, `./preview.css`, `./shell.css`,
  `./codicon.css`, `./plugin-icon.png`), so the output works at a domain root or under a
  GitHub Pages project subpath such as `https://user.github.io/repo/`.
- `.nojekyll` is included so Pages serves all files without Jekyll processing.
- There is no server: `rest()` calls run the bundled `staticBackend`, `localStorage` persists
  `{ version, scenario, state }` under `<storageKey>-backend`, and switching scenarios resets
  the engine and reloads the page. Reset/state endpoints are handled entirely client-side.
- If `localStorage` is unavailable (private mode, quota), storage is best-effort and state falls
  back to memory for the session.
- Downloads work through `reply.download` / `reply.bytes` and the browser Blob download helper.
  Same-origin `window.open`/link navigations under `apiBase` are intercepted and routed to the
  static engine as `GET` requests.
- The shell preferences (theme, width, height, zoom, locale, sidebar/controls) persist in
  `localStorage` under `storageKey` and can be overridden with URL query parameters.

A typical plugin Pages workflow runs `npm ci`, `npm run preview:build` (mapping to
`hermes-preview build`), uploads `dist/preview` as the Pages artifact and deploys it. Each plugin
keeps its own Pages workflow.

## Migration guide from a copied preview

Earlier plugins copied the shell, styles, SDK, server and static API into their `preview/`
folder. To migrate a plugin:

1. Add `@nemoking1210/hermes-plugin-preview` as a dev dependency and point the plugin scripts at
   the CLI: `preview`: `hermes-preview dev`, `preview:open`: `hermes-preview dev --open`,
   `preview:build`: `hermes-preview build`. Remove framework-provided `@vscode/codicons` from the
   plugin's dependencies (keep `esbuild` only if the production bundle still uses it).
2. Delete the copied shared files: `preview/sdk.js`, `preview/shell.js`, `preview/shell.css`,
   `preview/styles.css`, `preview/state.js`, `preview/lib/preferences.js`,
   `scripts/preview.mjs`, `scripts/build-preview.mjs`, and `preview/main.js` after moving its
   plugin-specific wiring into `preview/preview.js`. Keep only `config.json`, `preview/preview.js`,
   `preview/static-backend.js`, `preview/backend.py`, optional `scenarios.json` and a short
   plugin-specific `preview/README.md` linking to this README.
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

## Release and npm publishing

Publishing is maintainer-only and must be explicitly requested; do not publish automatically or
from a tag workflow. `publishConfig.access` is `public`.

1. Ensure the working tree is clean on `main`, update `package.json` / `package-lock.json`
   version following SemVer, and add the matching `CHANGELOG.md` entry.
2. Run all gates from the framework repository root and confirm they are green:

   ```bash
   npm test
   npm run test:python
   npm run lint
   npm run format:check
   npm pack --dry-run
   ```

   Inspect the dry-run file list: `bin/`, `src/` (including `src/python/hermes_preview`),
   `README.md`, `CHANGELOG.md` and `LICENSE` are included; `tests/`, `examples/`, CI files and
   `__pycache__` bytecode are excluded.

3. Authenticate with `npm login` if needed, then publish with the explicit public access flag:

   ```bash
   npm publish --access public
   ```

4. Verify the release, for example
   `npm view @nemoking1210/hermes-plugin-preview@0.1.0 version`.

Do not push tags, shared branches or publish releases unless the maintainer explicitly asks.

## Framework development

The framework repository has Node and Python tests, linting and formatting gates:

```bash
npm ci
npm test                # node:test JS suite
npm run test:python     # pytest suite for src/python/hermes_preview
npm run lint
npm run format:check
```

`examples/sample-plugin/` is the fixture plugin used by integration tests and documentation. Its
generated `preview/.build/` and `.preview-data/` directories are ignored by git, ESLint and
Prettier.
