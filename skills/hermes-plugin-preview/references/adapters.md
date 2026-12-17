# Preview and backend adapters

## `preview/preview.js` — `definePreview(definition)`

Default export. Validates and freezes the definition.

| Field           | Required | Description                                                                                                                                                                                             |
| --------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `navigation`    | yes      | Non-empty groups `{ id, label, nested?, items: [{ id, label, view, section, icon? }] }`; `icon` is a component or string name resolved from `icons`/`sdk.icons`; `view` is usually `page` or `settings` |
| `scenarios`     | yes      | Non-empty `{ id, label, description? }` entries with unique ids; first is default                                                                                                                       |
| `render`        | yes      | `render({ view, section, services }) => ReactNode` returns the plugin UI tree                                                                                                                           |
| `locales`       | no       | `[id, label]` pairs; defaults to 14 Hermes locales                                                                                                                                                      |
| `styles`        | no       | CSS strings injected into head; import plugin CSS as text                                                                                                                                               |
| `i18n`          | no       | Catalogs keyed by locale; falls back to `en`, then the key                                                                                                                                              |
| `setup`         | no       | `setup(services) => hooks`; runs once on mount                                                                                                                                                          |
| `sdk`           | no       | `{ host?, icons?, bundles? }` forwarded to `configureSdk`                                                                                                                                               |
| `staticBackend` | no       | Backend from `defineStaticBackend`; required by `hermes-preview build`                                                                                                                                  |

Services passed to `setup` and `render`:

- `rest(path, { method, body }?)` — dev proxy fetch or static engine call; rejects with
  `code`/`params`/`detail`.
- `host` — `{ notify({ kind, message }), navigate(path), openExternal(url) }`.
- `icons` — shared SVG icon components (`icons.Layers3`, `icons.Settings`, ...) plus custom
  icons registered through `sdk.icons`; navigation items can reference them by name.
- `queryClient` — `{ invalidateQueries({ queryKey? }), setQueryData(key, updater) }`.
- `config` — resolved config object.
- `storage` — safe `{ getItem, setItem, removeItem }` wrapper.
- `clipboard` — `{ writeText(text) }`.
- `timers` — `{ setInterval(fn, ms) => cancel }`.
- `os` — `{ openExternal(url), writeClipboard(text) }`.
- `styles` — `{ inject(css) => dispose }`.

Lifecycle hooks returned from `setup`: `onLocaleChange(locale, services)`,
`onRouteChange(route, services)`, `onScenarioChange(scenario, services)`; each may be async.

Import helpers from `@nemoking/hermes-plugin-preview` (or `/browser`). Plugin components keep
importing `@hermes/plugin-sdk`; the bundler aliases it to the framework's mock SDK.

Minimal example:

```js
import { jsx } from 'react/jsx-runtime'
import { definePreview, icons } from '@nemoking/hermes-plugin-preview'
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
  ],
  scenarios: [
    { id: 'demo', label: 'Demo' },
    { id: 'empty', label: 'Empty' },
  ],
  styles: [pluginStyles],
  staticBackend,
  setup(services) {
    setRest(services.rest)
  },
  render({ view, section, services }) {
    return jsx(App, { section, services })
  },
})
```

## `preview/static-backend.js` — `defineStaticBackend(definition)`

Browser-side backend used by the static build. The engine owns routing, persistence, scenario
reset, error normalization and downloads.

| Option                        | Description                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| `version`                     | Positive schema version (default `1`)                                                 |
| `reset(scenario, ctx)`        | Required; returns initial state. `ctx = { dataset, scenario, reply, error, helpers }` |
| `handle(ctx)`                 | Required; `ctx` adds `{ method, path, query, body, state }`                           |
| `migrate(state, fromVersion)` | Optional; called when stored version is older                                         |

`path` is relative to `apiBase` without query. `query` is `URLSearchParams`; `body` is parsed
JSON. Mutate `ctx.state` (or assign `ctx.state = next`); successful calls commit and persist,
errors roll back to the snapshot. Return JSON-serializable data, a `reply` constructor, or throw
`PreviewApiError`.

```js
import { PreviewApiError, defineStaticBackend, reply } from '@nemoking/hermes-plugin-preview'

export default defineStaticBackend({
  version: 1,
  reset(scenario, ctx) {
    const scenarios = ctx.dataset.scenarios || {}
    return ctx.helpers.clone(scenarios[scenario] || { items: [] })
  },
  handle(ctx) {
    const { method, path, body, state } = ctx
    if (method === 'GET' && path === '/items') return { items: state.items }
    if (method === 'POST' && path === '/items') {
      if (!body || typeof body.name !== 'string' || !body.name.trim()) {
        throw new PreviewApiError('bad_request', { status: 400, detail: 'Name required' })
      }
      state.items.push({ id: state.items.length + 1, name: body.name.trim() })
      return { items: state.items }
    }
    if (method === 'GET' && path === '/export') {
      return reply.download('items.json', 'application/json', JSON.stringify(state.items))
    }
    throw new PreviewApiError('not_found', { status: 404 })
  },
})
```

- `PreviewApiError(code, { status = 400, params = {}, detail = null })` serializes as
  `{ code, params, detail }`; non-preview errors become `unknown` 500.
- `reply.download(filename, contentType, content)`, `reply.bytes(contentType, content, filename)`,
  `reply.status(status, body, headers)`.
- State envelope in `localStorage` (`<storageKey>-backend`):
  `{ "version": 1, "scenario": "demo", "state": {...} }`. Corrupt/missing/unknown-scenario state
  resets; newer stored version resets; older version runs `migrate` or resets.

## Preview services worth knowing

Runtime services include `events`, `files`, `hostLog` and extended `storage` (`keys`, `getJSON`, `setJSON`, `clear`) plus `useMutation` and additional `useQuery` options in the mock SDK. `createRuntime` accepts `serviceOverrides` for tests.

`services.rest` supports `.use((request, next) => ...)` onion middleware (delay, short-circuit,
throw or hang requests for loading skeletons); `services.network` records requests for the shell's
Network inspector and exposes `replay(id)`; `services.clock` simulates time and sends
`X-Preview-Now` in dev. Python adapters can read `BackendContext.clock.now()`. `preview/config.json`
supports `simulation` (`delayMs`, `rules` with `path`/`method`/`delayMs`/`hang`/`status`/`code`).

`preview/config.json` `backend.runtime: "static"` runs `preview/static-backend.js` in dev mode via
a local Node HTTP server implementing the same contract as the Python runner. Python adapters may
use `async def` `reset`/`handle` and the optional `hermes_preview.routing.Router`.

## `preview/backend.py` — Python adapter

Must export `create_backend(context)`. `context` fields: `plugin_root`, `preview_dir`,
`data_dir`, `prefix`, `dataset`. Return an object implementing `PreviewBackend`:

- `reset(scenario: str) -> str | None` — seed state, optionally return canonical scenario id.
- `handle(method, path, query: dict[str, list[str]], body) -> object` — `path` is relative to
  `prefix`; return a JSON-serializable value or `FileResponse`; raise `PreviewError`.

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
        if method == "GET" and path == "/export":
            return FileResponse(content="{}", content_type="application/json", filename="items.json")
        raise PreviewError("not_found", status=404)


def create_backend(context: BackendContext) -> PluginBackend:
    return PluginBackend(context)
```

Errors: `PreviewError(code, status=400, params=None, detail=None)` becomes
`{ "code", "params", "detail" }`; invalid JSON bodies become `bad_request` 400; unexpected
exceptions become `unknown` 500.

Python runner endpoints: `GET /__preview/ping`, `GET /__preview/state`,
`POST /__preview/reset`; `OPTIONS` returns 204 with CORS headers.
