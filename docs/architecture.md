# Architecture

`@nemoking/hermes-plugin-preview` is split into three layers that share a single contract:
the **browser runtime** that runs inside the preview page, the **CLI** that builds and serves it,
and the **Python dev backend runner** that serves the real plugin API during development.

## Repository layout

```text
bin/
  hermes-preview.mjs          # thin executable → src/cli/run.mjs

src/
  browser/                    # browser runtime (bundled by esbuild)
    index.js                  # public API exports
    entry.js                  # React bootstrap (only reader of PREVIEW_STATIC)
    definition.js             # definePreview
    locales.js                # 14 default locales
    core/                     # framework-agnostic primitives
      controls.js             # control/state definitions, values, conditions, URL serialization
      errors.js               # runtime error store and window error listeners
      hooks.js                # useValue, useMediaQuery
      state.js                # $locale, $route, $toasts atoms
      utils.js                # cx, isPlainObject, cloneValue
    runtime/                  # runtime wiring and adapters
      runtime.js              # createRuntime → services + lifecycle hooks
      controls.js             # persistent control store (services.controls)
      clock.js                # simulated clock (services.clock)
      network.js              # request log/replay (services.network)
      simulation.js           # config-driven latency/fault middleware
      rest.js                 # rest pipeline + dev fetch / static engine adapters
      open-interception.js    # window.open API routing
      services/               # injectable browser services
        clipboard.js
        storage.js
        styles.js
        timers.js
    sdk/                      # mock @hermes/plugin-sdk
      index.js                # facade + configureSdk
      icons.js                # icon set, Codicon, resetIcons
      i18n.js                 # catalogs, translate, hooks
      query.js                # queryClient, useQuery
      host.js                 # host methods, pluginSettingsHref
      primitives.js           # Button, Input, SearchField, ListRow, ...
      overlays.js             # Select, Tabs, Dialog, Dropdown, Popover, Tip, ...
      tooltip-position.js     # viewport-aware tooltip placement helper
      constants.js            # contribution area constants
    shell/                    # Storybook-style preview chrome
      shell.js                # PreviewShell
      controls.js             # shell controls, options, shortcuts dialog
      control-fields.js       # plugin control renderer panel
      network-panel.js        # Network inspector panel
      error-overlay.js        # runtime error overlay
      navigation.js           # dynamic navigation evaluation
      shell-config.js         # shell config defaults/features/theme/viewports
      flags.js                # inline SVG locale flags
      preferences.js          # pure preference model (DOM-free)
      shell.css
    static/                   # static build backend
      backend.js              # defineStaticBackend, PreviewApiError
      engine.js               # createStaticEngine
      downloads.js            # reply constructors, Blob downloads
    styles/
      preview.css             # Hermes theme tokens and base styles
  cli/                        # Node CLI (ESM)
    run.mjs                   # command registry + runCli
    args.mjs                  # argument parsing
    commands/
      dev.mjs                 # startDevServer orchestration
      build.mjs               # buildPreview
      init.mjs                # initPreview
    dev/                      # dev server internals
      backend.mjs             # Python runner / backend.command process
      handler.mjs             # routes, SSE, proxy dispatch
      http.mjs                # HTTP helpers, port discovery, openBrowser
    framework/                # shared framework infrastructure
      assets.mjs              # Codicon + frameworkStyleAssets manifest
      bundle.mjs              # esbuild build/watch
      page.mjs                # index.html rendering
      paths.mjs               # package/browser/python paths
    project/                  # plugin project definition
      config.mjs              # config.json + scenarios.json loading
      manifest.mjs            # plugin.yaml / package.json identity
      templates.mjs           # init scaffold templates
  python/
    hermes_preview/           # stdlib-only Python runner
      __init__.py
      __main__.py             # CLI entry: python -m hermes_preview
      adapter.py              # BackendContext, PreviewBackend
      errors.py               # PreviewError
      responses.py            # FileResponse
      loader.py               # adapter import + create_backend factory
      routing.py              # optional Router helper
      server.py               # HTTP handler and server factory

src/testing/index.js          # renderPreview/createTestBackend/createTestServices helpers

types/
  index.d.ts                  # TypeScript declarations for the public browser API
  testing.d.ts                # TypeScript declarations for ./testing
schemas/
  config.schema.json          # JSON Schema for preview/config.json
  scenarios.schema.json       # JSON Schema for preview/scenarios.json

tests/
  browser/                    # browser/runtime unit tests (node:test)
  cli/                        # CLI, bundler, dev server, config tests
  repo/                       # package metadata, docs, schemas, types and CI checks
  types/                      # TypeScript usage fixture checked by npm run typecheck
  python/                     # pytest runner suite

docs/                         # reference and architecture docs
skills/hermes-plugin-preview/ # distributable agent skill + editor rule templates
  SKILL.md
  references/
  rules/
examples/sample-plugin/       # fixture plugin used by tests and docs
scripts/test-js.mjs           # recursive JS test runner
```

## Layer diagram

```text
                    ┌──────────────────────────────────────────────┐
                    │             plugin preview files             │
                    │  preview.js · static-backend.js · backend.py │
                    │  config.json · scenarios.json                 │
                    └───────┬───────────────────────┬──────────────┘
                            │ definePreview         │ create_backend(context)
                            ▼                       ▼
┌─────────────────────────────────────┐   ┌────────────────────────────┐
│           CLI (src/cli)             │   │ Python runner              │
│  commands/ · dev/ · framework/      │   │ (src/python/hermes_preview)│
│  project/                           │   │ loader · server · adapter  │
└──────────────┬──────────────────────┘   └──────────────┬─────────────┘
               │ bundles with esbuild                     │ HTTP proxy
               ▼                                          ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    Browser runtime (src/browser)                     │
│  entry → runtime → services (rest, storage, clipboard, timers, ...)  │
│  shell/ + preferences  ·  sdk/ (@hermes/plugin-sdk mock)             │
│  static/ (backend contract → engine: state, migration, replies)      │
└──────────────────────────────────────────────────────────────────────┘
```

## Browser runtime (`src/browser/`)

The public API is exported from `index.js`:

- `definition.js` — `definePreview` validation and defaulting.
- `locales.js` — the 14 default locales.
- `static/backend.js` — `defineStaticBackend` and `PreviewApiError` contract.
- `static/engine.js` — `createStaticEngine` (routing, persistence envelope, migration, replies);
  re-exports the backend contract for compatibility.
- `static/downloads.js` — `reply` constructors and Blob download helper.
- `sdk/` — UI primitives, i18n, query cache, icon set and host mock used as `@hermes/plugin-sdk`.

Internal folder boundaries:

| Folder              | Responsibility                                                                  |
| ------------------- | ------------------------------------------------------------------------------- |
| `core/`             | Generic primitives with no feature knowledge (`cx`, `cloneValue`, atoms, hooks) |
| `runtime/`          | Assembles services, adapters and open interception for dev/static modes         |
| `runtime/services/` | Storage, clipboard, timer and style-injection services                          |
| `sdk/`              | Mock SDK facade and its focused submodules                                      |
| `shell/`            | Preview chrome React components, controls and pure preference model             |
| `static/`           | Static backend contract, persistence engine and download replies                |
| `styles/`           | Shared framework CSS (theme tokens and base styles)                             |

`runtime/runtime.js`, `sdk/index.js` and `static/engine.js` keep re-exports of their helpers so
internal imports stay stable.

## CLI (`src/cli/`)

| Folder       | Responsibility                                                       |
| ------------ | -------------------------------------------------------------------- |
| root         | `run.mjs` command registry and `args.mjs` strict parsing             |
| `commands/`  | One module per command (`dev`, `build`, `init`)                      |
| `dev/`       | Dev server internals: backend process, HTTP helpers, route handler   |
| `framework/` | Shared infrastructure: paths, asset manifest, esbuild bundling, page |
| `project/`   | Plugin project model: manifest parsing, config loading, templates    |

Adding a CLI command means registering its handler in `run.mjs` and its parsing rules in
`args.mjs`; shared paths/assets/config stay untouched.

## Python backend runner (`src/python/hermes_preview/`)

A small flat package is intentional: the documented import paths
(`hermes_preview.adapter`, `.errors`, `.responses`) are part of the plugin adapter contract.

- `adapter.py` — `BackendContext` and `PreviewBackend` base contract.
- `errors.py` — `PreviewError` with structured payload (`code`, `params`, `detail`).
- `responses.py` — `FileResponse` attachment type.
- `loader.py` — imports the adapter module and calls `create_backend(context)`, with a fallback
  path loader for shadowed `preview` packages.
- `server.py` — stdlib threaded HTTP handler: prefix stripping, JSON parsing, structured errors,
  `/__preview/*` endpoints and CORS.
- `__main__.py` — CLI flags, dataset loading, server startup and `PORT <n>` announcement.

The runner is stdlib-only and targets Python >= 3.11 so plugins do not need extra dependencies.

## Extension points

- **Plugin preview entry** — `definePreview` navigation, scenarios, locales, i18n, styles, setup
  hooks, explicit services and optional `sdk` overrides.
- **Dev backend** — Python adapter (`backend.adapter`) or any process implementing the
  `PORT <n>` + prefix contract via `backend.command`.
- **Static backend** — `defineStaticBackend` handlers, versioned `migrate`, `reply` helpers and
  structured `PreviewApiError`.
- **Scaffolding** — templates in `src/cli/project/templates.mjs`; asset routes in
  `src/cli/framework/assets.mjs`; agent guidance source in `skills/hermes-plugin-preview/`.
- **Console commands** — command handlers in `src/cli/commands/` registered in `src/cli/run.mjs`.
- **Agent integration** — `hermes-preview init --agents` copies the skill and rule templates from
  `skills/` into the plugin (see [ai-agents.md](./ai-agents.md)).
- **Editor validation and types** — JSON Schemas in `schemas/` validate preview config/scenarios;
  `types/index.d.ts` declares the browser API and is checked by `npm run typecheck`.

## Dependency direction

- `core/` depends on nothing but React hooks where needed.
- `sdk/`, `static/` and `shell/` depend on `core/`; `shell/` and `runtime/` also consume the SDK.
- `entry.js` wires `shell/`, `sdk/`, `runtime/` and `styles/` together.
- Browser modules never import Node or CLI modules.
- CLI layers flow inward: `commands/` → `dev/`, `framework/`, `project/`; `framework/bundle.mjs`
  may import `project/config.mjs` and `project/templates.mjs` may import `framework/paths.mjs`;
  shared config/paths never import commands.
- CLI resolves browser entry/CSS paths through `src/cli/framework/paths.mjs` and bundles browser
  sources with esbuild.
- The browser runtime never spawns processes; in dev mode it talks to the CLI proxy over HTTP,
  and in static mode it runs the static engine in-process.
- The Python package does not import JavaScript or read preview bundles — its only contract is the
  HTTP request/response shape documented in [python-backend.md](./python-backend.md).

## Tests

Tests mirror the source layout: `tests/browser/` covers the browser runtime, shell, SDK and
static engine; `tests/cli/` covers CLI commands, config, bundling and the dev server;
`tests/repo/` checks package metadata, docs contracts and CI; `tests/python/` runs the Python
runner. `scripts/test-js.mjs` discovers `*.test.js` recursively.
