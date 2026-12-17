# Browser API reference

Import browser helpers from `@nemoking/hermes-plugin-preview` (the `/browser` subpath is an
alias). During preview bundling, `@hermes/plugin-sdk` is aliased to the framework's mock SDK, so
plugin components can keep importing `@hermes/plugin-sdk` while being previewed.
TypeScript declarations for this API ship in `types/index.d.ts` and are exposed through the
package `types` field and `exports` type conditions.

- [`definePreview`](#definepreviewdefinition)
- [Services and lifecycle hooks](#services-and-lifecycle-hooks)
- [`defineStaticBackend`](#definestaticbackenddefinition)
- [`PreviewApiError`](#previewapierrorcode-options)
- [`reply`](#reply)
- [State envelope and migration](#state-envelope-and-migration)
- [`createStaticEngine`](#createstaticengineoptions-advanced)
- [Static backend vs loopback interception](#static-backend-vs-loopback-interception)

## `definePreview(definition)`

Default export of `preview/preview.js`. Validates and freezes the preview definition.

| Field           | Required | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `navigation`    | yes      | Non-empty array of navigation groups: `{ id, label, nested?, items: [{ id, label, view, section, icon? }] }`. `icon` accepts an icon component or a string icon name. `view` is normally `page` or `settings`.                                                                                                                                                                                                                                                                      |
| `scenarios`     | yes      | Non-empty array of `{ id, label, description? }` entries with unique non-empty string ids. The first scenario is the default.                                                                                                                                                                                                                                                                                                                                                       |
| `render`        | yes      | `render({ view, section, services }) => ReactNode`. Returns the plugin's page or settings tree for the active route. `services` is the same service object passed to `setup`.                                                                                                                                                                                                                                                                                                       |
| `locales`       | no       | Array of `[id, label]` pairs. Defaults to the 14 Hermes locales: `en`, `ru`, `uk`, `es`, `pt`, `de`, `fr`, `it`, `tr`, `zh`, `zh-hant`, `ja`, `ko`, `ar`.                                                                                                                                                                                                                                                                                                                           |
| `styles`        | no       | Array of CSS strings injected into the document head. With esbuild's CSS text loader, import a stylesheet (`import css from './styles.css'`) and pass `styles: [css]`. The preview applies Hermes Desktop's Tailwind preflight reset, base typography and global UI defaults (border color, selection highlight, scrollbars, button cursor) to rendered plugin UI (including SDK portals), so plugin markup lays out as it does in Hermes; plugin styles always override the reset. |
| `i18n`          | no       | Translation catalogs keyed by locale id with nested objects. Lookups fall back to `en`, then to the key itself.                                                                                                                                                                                                                                                                                                                                                                     |
| `setup`         | no       | `setup(services) => hooks`. Runs once when the preview mounts. Return lifecycle hooks (see below). Defaults to `() => ({})`.                                                                                                                                                                                                                                                                                                                                                        |
| `sdk`           | no       | Object forwarded to `configureSdk` after `i18n` bundles: `{ host?, icons?, bundles? }` to override mock host methods (`notify`, `navigate`, `openExternal`), add custom SVG icons (`{ Name: [pathD, ...] }`) or replace bundles.                                                                                                                                                                                                                                                    |
| `staticBackend` | no       | Backend created with `defineStaticBackend` (or `null`). Required by `hermes-preview build`.                                                                                                                                                                                                                                                                                                                                                                                         |

Navigation `icon` values may be icon components (`icons.Layers3`) or string names (`'Layers3'`).
String names are resolved against the SDK icon registry when the shell renders, so custom icons
added with `sdk.icons` (for example `{ icon: 'Custom' }`) work even though `definePreview` runs
before `configureSdk`.

Minimal example:

```js
import { jsx } from 'react/jsx-runtime'
import { definePreview, icons } from '@nemoking/hermes-plugin-preview'
import { setRest } from '../desktop/src/api.js'
import { App } from '../desktop/src/pages/App.js'
import { SettingsPage } from '../desktop/src/pages/SettingsPage.js'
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

## Plugin controls and states

`definePreview` accepts optional `controls` and `states` arrays. Each control is rendered in the
right-hand Controls panel after Content and before Actions; values are passed to `render` and
persist in `localStorage` under `<storageKey>:controls` (unless `persist: false`) and in the URL as
`c_<id>` query parameters.

```js
definePreview({
  controls: [
    {
      id: 'loading',
      type: 'select',
      label: 'Loading target',
      description: 'Which request stays pending',
      group: 'Loading states',
      options: [
        { value: 'none', label: 'Off' },
        { value: 'app', label: 'App' },
      ],
      defaultValue: 'none',
    },
  ],
  states: [
    {
      id: 'loading-app',
      label: 'App loading',
      description: 'Overview query stays pending',
      controls: { loading: 'app' },
      route: { view: 'page', section: 'general' },
      scenario: 'calendar', // optional; controls and route survive the reload
    },
  ],
  render({ controls, setControl, resetControls, services }) {
    return renderApp({ loading: controls.loading, onChange: setControl, services })
  },
})
```

Control fields: `id`, `type`, `label`, `description`, `hint`, `group`, `order`, `defaultValue`,
`defaultsByScenario`, `visibleWhen`, `disabled`, `disabledWhen`, `persist`, `required`, `validate`,
plus type-specific fields (`options` for `select`/`multiselect`/`chips`, `min`/`max`/`step`/`unit`
for numeric types, `rows`, `placeholder`, `maxLength`, `format`, `onClick`, `component`).

Supported types: `boolean`, `select`, `multiselect`, `text`, `textarea`, `number`, `slider`,
`color`, `date`, `time`, `chips`, `json`, `file`, `action`, `status`, `separator`, `heading`,
`callout`, `custom`.

Navigation items accept `params` (exposed to `render({ params })` and serialized as `p_<key>` URL query keys), dynamic `label`/`description`/`badge` functions, and `visibleWhen`/`disabledWhen` conditions evaluated against current control values.

Shell slots declared with `definePreview({ shell: { toolbar, controlsBefore, controlsAfter, sidebarFooter } })` render plugin React components in the toolbar, top/bottom of the Controls scroll area and sidebar footer. Each component receives `{ services, config, route, scenario, controls, setControl, resetControls, setLocale }`, and entries are sorted by `order`.

Groups in both side panels are collapsible: click a group heading (or focus it and press Enter/Space) to fold its content; the chevron rotates, `aria-expanded` reflects state and the body height animates smoothly (`grid-template-rows` transition, disabled under `prefers-reduced-motion`). Collapsed group ids persist in localStorage under `<storageKey>:collapsed-groups`.

Both side panels are tabbed. Built-in tabs: sidebar **Explorer** and **Scenarios** (when
`features.scenario` is enabled and scenarios exist); controls **Controls** and **Network** (when
the runtime has a network log and `features.network` is enabled). The active tab per panel persists
in localStorage under `<storageKey>:panel-tabs`.

Plugins can append their own tabs through `definePreview({ shell: { sidebarTabs, controlsTabs } })`:

```js
definePreview({
  shell: {
    sidebarTabs: [
      {
        id: 'assets',
        label: 'Assets',
        icon: icons.Archive,
        order: 20,
        component: ({ controls, setLocale, services }) => jsx(AssetsPanel, { controls }),
      },
    ],
    controlsTabs: [
      {
        id: 'debug',
        label: 'Debug',
        component: ({ controls, scenario }) => jsx(DebugPanel, { controls, scenario }),
      },
    ],
  },
})
```

Tab ids must be unique per panel and cannot reuse built-in ids (`explorer`, `scenarios`,
`controls`, `network`). Entries sort by `order` (default `10`; built-in Controls/Explorer are `0`,
Scenarios/Network are `100`). `label` may be a string or `(ctx) => string`, `icon` accepts an icon
component or icon name, and `component` receives the same context as shell slots plus
`tab: { id, label }`.

Both side panels (Explorer and Controls) are resizable on desktop: drag the inner-edge handle
or focus it and use ArrowLeft/ArrowRight (10 px steps); double-click resets to the configured
default. Widths persist in shell preferences (`sidebarWidth`, `controlsWidth`) and URL query keys
of the same names (`180–420 px` for the sidebar, `220–560 px` for Controls).

Config-driven shell options live in `preview/config.json`: `defaults`, `features`, `theme` (tokens and custom accents), `viewports` and `pseudoLocale` (adds the `en-XA` pseudo-locale).

The Canvas group includes an orientation action (`Swap orientation`) that swaps the preview width and height while preserving the `full` width / `fit` height sentinels, a `Window border radius` control (`windowRadius`, 0–32 px, default `15` px matching Hermes) that sets the preview window corner radius, and a `Reduced motion` toggle that disables CSS animations, transitions and smooth scrolling inside the preview window. The Content group includes a `Right-to-left` toggle that sets `dir="rtl"` on the preview window; its preference, the window-radius preference and the reduced-motion preference persist in shell preferences and round-trip through the `windowRadius`, `rtl` and `reducedMotion` URL query keys. Each control is gated by `features.orientation`, `features.windowRadius`, `features.rtl` and `features.reducedMotion`.

States (`{ id, label, description?, icon?, controls?, scenario?, route?, onSelect? }`) render as
buttons in a States section; selecting one applies its control values, navigates to `route` and
switches `scenario` (saving a pending state key `<storageKey>:pending-state` so values and route
survive the scenario reload). The active state id persists under `<storageKey>:active-state`.
Clicking the already active state toggles it off: controls it set reset to defaults, the active
highlight clears and `onStateChange` emits with `state: null`. URL values are parsed by declared control type only and malformed
values fall back to defaults.

## Services and lifecycle hooks

`setup(services)` receives (and `render` can use) these services:

| Service       | Shape and behavior                                                                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rest`        | `rest(path, { method, body }?) => Promise<unknown>`. Dev mode fetches `<apiBase><path>` and sends JSON bodies; non-2xx responses reject with `code`, `params` and `detail`. Static mode delegates to the static backend engine. |
| `host`        | `{ notify({ kind, message }), navigate(path), openExternal(url) }`. `notify` shows a shell toast, `navigate` switches the preview/plugin settings route, `openExternal` opens a new tab.                                        |
| `icons`       | Shared SVG icon components (for example `icons.Layers3`, `icons.Settings`, `icons.Calendar`), plus custom icons added through `sdk.icons`. These can be referenced by name in navigation.                                       |
| `queryClient` | `{ invalidateQueries({ queryKey? }), setQueryData(key, updater) }` used by the mock SDK `useQuery`.                                                                                                                             |
| `config`      | Resolved preview config (`title`, `subtitle`, `icon`, `apiBase`, `storageKey`, `backend`, ...).                                                                                                                                 |
| `storage`     | Safe wrapper `{ getItem, setItem, removeItem }` around browser `localStorage`; reads return `null` and writes are best-effort when storage is unavailable.                                                                      |
| `clipboard`   | `{ writeText(text) }` using the async Clipboard API when available, with a textarea fallback.                                                                                                                                   |
| `timers`      | `{ setInterval(fn, ms) => cancel }` returning a cancel function.                                                                                                                                                                |
| `os`          | `{ openExternal(url), writeClipboard(text) }` convenience aliases.                                                                                                                                                              |
| `styles`      | `{ inject(css) => dispose }` injects additional CSS into the document head.                                                                                                                                                     |
| `controls`    | `{ get(id), getAll(), set(id, value), reset(id?), subscribe(listener), atom }` accessing plugin control values; `set` returns `{ ok, value?, error? }`.                                                                         |
| `network`     | `{ list(), get(id), clear(), subscribe(listener), atom, replay(id) }`; records `{ id, path, method, body, startedAt, durationMs, status, result?, error? }` for every `rest` call, including pending and failed ones.           |
| `clock`       | `{ now(), offsetMs(), setOffset(ms), advance(ms), reset(), atom }` simulated clock; static backends receive it as `ctx.helpers.now()` and dev requests send the `X-Preview-Now` header.                                         |

`services.rest` is an onion middleware pipeline: `services.rest.use((request, next) => ...)`
registers `(request, next)` middleware where `request` is `{ path, method, body }` and `next`
continues inward. Middleware can delay, short-circuit, throw or hang (for example to keep a
skeleton pending); the returned function unregisters it. `config.json` `simulation` rules are
installed as the first middleware (`delayMs`, `rules` with `path`, optional `method`, `delayMs`,
`hang`, `status`/`code`/`params`/`detail`).

The shell renders a dedicated **Network** tab from `services.network` (toggle with
`features.network` in `preview/config.json`). Each request row shows method, full path (with a
title tooltip), status `pending`/`ok <ms>`/`error`, UTC start time, request/response byte sizes,
compact request-body and response previews, an error summary (message, HTTP status, code,
detail), a native expandable **Details** section with pretty-printed request, response and error
data, plus Replay and Clear actions.

Mock SDK query helpers: `queryClient` exposes `invalidateQueries`, `setQueryData`, `getQueryData`, `removeQueries` and `clear`. `useQuery` accepts `initialData`, `staleTime`, `retry` and `retryDelay` and returns `{ data, error, isPending, isFetching, refetch }`. `useMutation({ mutationFn, onSuccess, onError, onSettled })` returns `{ mutate, mutateAsync, data, error, isPending, isSuccess, reset }`.

`setup` may return lifecycle hooks. Each hook is called with the event payload followed by
`services`, and may be async:

- `onLocaleChange(locale, services)`
- `onRouteChange(route, services)` where `route` is `{ view, section }`
- `onScenarioChange(scenario, services)`
- `onControlChange({ id, value, previous, values }, services)`
- `onStateChange({ state, controls, route, scenario }, services)`

## Testing helpers

`@nemoking/hermes-plugin-preview/testing` exports DOM-free helpers for plugin tests:

- `renderPreview(definition, { route?, controls?, scenario?, locale?, services? })` configures the
  definition's `i18n` bundles and requested locale, then renders `definition.render` with
  normalized control values and stub services to static markup.
- `createTestServices(overrides?)` builds the stub services object; override `rest` to provide
  request handlers.
- `createTestBackend(definition, { dataset?, scenario?, config?, storage? })` wraps
  `definition.staticBackend` in `createStaticEngine` and returns `{ engine, request, reset, state }`.

## Runtime error overlay

Window `error` and `unhandledrejection` events are collected into `runtimeErrors` from
`src/browser/core/errors.js` and rendered by the shell as a dismissible overlay with message,
stack and Reload/Dismiss actions.

## `defineStaticBackend(definition)`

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
import { PreviewApiError, defineStaticBackend, reply } from '@nemoking/hermes-plugin-preview'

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

## `PreviewApiError(code, options?)`

`code` is a stable string error code. Options: `status` (default `400`), `params` (default `{}`)
and `detail` (default `null`). The engine serializes it as `{ code, params, detail }` with the
HTTP-like status and exposes it on rejected `rest()` calls.

## `reply`

Tagged response constructors returned from `handle`:

- `reply.download(filename, contentType, content)` — trigger a browser file download.
- `reply.bytes(contentType, content, filename = 'download')` — binary/content download.
- `reply.status(status, body, headers = {})` — for `status < 400` the engine returns `body`; for
  `status >= 400` it throws `PreviewApiError` using `body.code` (default `request_failed`),
  `body.params` and `body.detail`.

The static engine owns the actual browser download via a Blob link; plugin code must not patch
`window.open` for exports.

## State envelope and migration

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

## `createStaticEngine(options)` (advanced)

Low-level engine used by the runtime and tests. Options: `{ backend, config, dataset, scenarios,
storage, download, now }`. Returns `{ state(), reset(scenario), request(path, opts) }`. Most
plugins only need `defineStaticBackend`.

## Static backend vs loopback interception

In static mode, `window.open` is wrapped so same-origin URLs under `apiBase` are routed to the
static engine as a `GET` request instead of navigating away (useful for export links). The
returned value is `null` for intercepted calls; unrelated URLs delegate to the original
`window.open`.
