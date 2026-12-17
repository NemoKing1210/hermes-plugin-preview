# Changelog

All notable changes to `@nemoking/hermes-plugin-preview` are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
Semantic Versioning.

## [Unreleased]

## [0.6.1] - 2026-12-17

### Fixed

- Theme `--radius-scalar` now matches Hermes Desktop's current `0.6` value (was stale `0.2`), so previewed plugin cards use the same corner radii as the real app.

## [0.6.0] - 2026-12-17

### Added

- `Window border radius` control in the Controls canvas group (`windowRadius`, 0–32 px, default
  `15` px matching Hermes window rounding), applied via the `--pv-window-radius` custom property,
  persisted in shell preferences, round-tripped through the `windowRadius` URL query parameter and
  gated by `features.windowRadius`.

### Fixed

- The right Controls panel content no longer touches the bottom edge: its tab panel no longer shrinks
  inside the scroll container and now keeps 56 px of space below the last item.

## [0.5.2] - 2026-12-17

### Fixed

- Modal dialogs (`DialogContent`, `ConfirmDialog`) now portal into the previewed plugin content
  container (`[data-hermes-preview-content]`, fallback `.pv-window`) instead of `document.body`, so
  their backdrop dims only the plugin UI and never covers the preview topbar, sidebar or controls.
  Dialog height is capped to the plugin window; the shell marks `.pv-window` with
  `data-hermes-preview-content`.

### Added

- Preview Controls now include a `Swap orientation` action (swaps preview width and height while
  preserving the `full`/`fit` sentinels), a `Right-to-left` toggle (`dir="rtl"` on the preview
  window) and a `Reduced motion` toggle that disables animations, transitions and smooth scrolling
  inside the preview window. Both toggles persist as preferences and round-trip through the `rtl`
  and `reducedMotion` URL query parameters; each control can be hidden with the new
  `features.orientation`, `features.rtl` and `features.reducedMotion` flags.

## [0.5.1] - 2026-12-17

### Fixed

- Plugin `select` controls now render with the styled shell `SelectControl` listbox instead of a
  native unstyled `<select>`, matching the rest of the preview controls panel (theme colors,
  chevron, keyboard/menu behavior, typed option values).
- The active state preset is persisted under `<storageKey>:active-state` and restored after a
  page reload, so the selected state stays highlighted while its controls/skeletons remain active.
- Clicking the already active state button toggles it off, resetting the controls it set to
  defaults, clearing the highlight/pending state and emitting `onStateChange` with `state: null`.

## [0.5.0] - 2026-12-17

### Added

- Resizable preview side panels: drag handles on the Explorer sidebar and Controls panel inner
  edges, keyboard ArrowLeft/ArrowRight resizing (10 px steps), double-click reset, clamped widths
  (`sidebarWidth` 180–420 px, `controlsWidth` 220–560 px), persistence in shell preferences and
  `sidebarWidth`/`controlsWidth` URL query parameters; handles are hidden on mobile drawers.
- Collapsible sidebar and controls groups: every `pv-group` heading (navigation groups, Scenarios,
  Canvas, Appearance, Content, States, plugin control groups, Network, Actions) is a disclosure
  button with a rotating chevron and `aria-expanded`, hiding its content when collapsed; collapsed
  ids persist under `<storageKey>:collapsed-groups`. Collapsing/expanding animates the body height
  smoothly with a `grid-template-rows` transition (disabled for reduced motion).
- Tabbed side panels: the sidebar has built-in **Explorer** and **Scenarios** tabs and the Controls
  panel has **Controls** and a dedicated **Network** tab (`features.network` toggles it). Active
  tabs persist under `<storageKey>:panel-tabs`, and plugins can add their own tabs with
  `definePreview({ shell: { sidebarTabs, controlsTabs } })` (validated ids/order/label/icon/
  component, reserved built-in ids rejected, full slot context plus `tab` metadata).
- Richer Network request rows: UTC start time, request/response byte sizes, response previews,
  expanded error summaries (message, HTTP status, code, detail), full path tooltip and an
  expandable **Details** section with pretty-printed request/response/error payloads.

### Fixed

- Navigation items without `disabledWhen` were incorrectly rendered disabled; disabled conditions
  now default to false and still honour static `disabled`.
- Runtime initializes its lifecycle-hook map before control mutations, so `setup` can call
  `services.controls.set(...)` without throwing; `serviceOverrides.controls` is preserved.
- Simulation path rules normalize trailing slashes on both rule and request paths.
- `renderPreview` now applies `definition.i18n` and the requested `locale`.
- `--state` bootstrap query parameter is consumed once by the preview entry and removed from the
  URL; pending scenario state, route and control values survive the reload.
- Network panel contrast/layout fixes for dark and light themes, compact Replay/Clear buttons and
  spacing above Clear.
- Shell no longer emits React warnings about non-array `jsxs` children or missing list keys in
  group bodies/headers.

## [0.4.1] - 2026-12-17

### Fixed

- Query listener notifications (`publishQuery`, `removeQueries`, `clear`) now call each active
  subscription's `listener` instead of invoking the subscription entry as a function, fixing
  `TypeError: listener is not a function` when previewed plugin queries resolve or cache entries
  are removed.

## [0.4.0] - 2026-12-17

### Added

- Plugin-declared preview controls (`definePreview({ controls })`) rendered in the right-hand
  Controls panel with labels, descriptions, hints, grouping, validation errors, conditional
  visibility and nineteen control types, including `custom` components and `json`/`file`/`action`/
  `status`/separator/heading/callout blocks. Values are passed to `render`, exposed as
  `services.controls` and emit `onControlChange`.
- Control values persist under `<storageKey>:controls` (skippable with `persist: false`) and round-
  trip through URL query keys `c_<id>`; malformed URL values fall back to defaults safely.
- State presets (`definePreview({ states })`) rendered in a States section that apply control
  values, route and optional scenario together; scenario switches preserve state across reload via
  a pending state key and emit `onStateChange`.
- Composable REST middleware (`services.rest.use`), request log/replay (`services.network`), shell
  Network inspector, config-driven latency/fault simulation (`preview/config.json` `simulation`)
  and a simulated clock (`services.clock`, `X-Preview-Now` header, Python `BackendContext.clock`
  and `POST /__preview/clock`).
- Configurable shell via `preview/config.json`: preference `defaults`, feature toggles, theme tokens
  and custom accents, custom viewport presets and an optional `en-XA` pseudo-locale.
- Route params (`p_<key>` URLs, `host.navigate`, `render({ params })`), conditional navigation items
  (`visibleWhen`/`disabledWhen`, dynamic `label`/`badge`/`description`), and `definePreview.shell`
  slots (`toolbar`, `controlsBefore`, `controlsAfter`, `sidebarFooter`).
- Mock SDK `useMutation`, query cache `getQueryData`/`removeQueries`/`clear`, `useQuery`
  `initialData`/`staleTime`/`retry`/`isFetching`, host action journal (`hostLog`), runtime event bus
  (`services.events`), file picker/download service (`services.files`), extended storage helpers
  and `createRuntime({ serviceOverrides })`.
- Backend parity: Python `reset`/`handle` may be async, optional `hermes_preview.routing.Router`
  helper, and `preview/config.json` `backend.runtime: "static"` to serve
  `preview/static-backend.js` from a local Node HTTP server in dev mode with file-backed state and
  a shared Python/JS contract test fixture.
- CLI: command-aware flags (`dev --host/--locale/--state/--no-watch`, `build --out`), a `doctor`
  command with `--json` diagnostics, a dismissible runtime error overlay and the
  `@nemoking/hermes-plugin-preview/testing` entry with `renderPreview`, `createTestServices` and
  `createTestBackend`.

## [0.3.0] - 2026-12-17

### Added

- GitHub Pages workflow that builds the sample plugin demo preview and deploys it to
  `https://nemoking1210.github.io/hermes-plugin-preview/` on pushes to `main`, plus a
  `build:demo` root script to build it locally.
- The preview shell locale selector now renders inline SVG flags next to full language names in
  a custom accessible listbox instead of a native `<select>`.

### Fixed

- Previewed plugin UI now receives Hermes Desktop's Tailwind v4 preflight reset, base typography
  and global UI defaults (zero heading/paragraph/list margins, unstyled lists, normalized form
  controls, `line-height: 1.5`, global `--dt-border` border color, selection highlight, overlay
  scrollbars, pointer cursor on interactive controls, `user-select: none`), scoped to the preview
  window and SDK portals, so browser default styles no longer alter plugin layouts compared with
  Hermes. Missing Hermes `--dt-*`/`--ui-*` tokens were added so plugin styles relying on them
  resolve, and the palette was synced with Hermes's runtime-applied `nous` preset (borders, input,
  muted surfaces, solid primary, success, selection and font stacks).
- `package.json` now declares the CLI binary as `bin/hermes-preview.mjs` without a leading `./`,
  matching npm's bin validation so the `hermes-preview` command is preserved when publishing.

## [0.2.0] - 2026-12-16

### Added

- Hermes-style appearance controls in the preview shell: color mode previews (Auto, Light, Dark),
  eight accent swatches and text size presets (90%–175%). Accent and text size persist with the
  shell preferences and support `accent` and `textSize` URL query parameters; accent overrides the
  Hermes accent tokens and text size scales the previewed plugin UI via the root font size.
- Expanded the sample fixture plugin into a grouped UI showcase: a tabbed overview page with
  typography, items, forms, lists, feedback, overlays and icon galleries, plus General, Appearance
  and Advanced settings sections, with a new nut plugin icon.

### Fixed

- `Button` no longer applies the default variant class as a size class, so `ghost`, `outline`,
  `link` and other non-default variants keep transparent backgrounds at the default size.
- Accent palettes now use theme-aware shades (lighter accents in dark mode, deeper yellow, green
  and cyan in light mode) so accent text, links and filled controls keep readable contrast.
- Tooltips now render in a fixed `document.body` portal, flip when there is not enough room and
  clamp inside the viewport, so they no longer get clipped by the preview window, leave the
  screen or create scrollbars in scrollable panels.

### Changed

- Preview shell range sliders (width and zoom) now use a custom `Slider` control and styled
  accent-filled track/thumb instead of the browser default range appearance.
- Preview shell rendering performance: viewport resize drags now update the stage through
  `requestAnimationFrame` and commit preferences once on pointer release instead of re-rendering
  the shell and plugin UI on every pointer move; the plugin story is memoized so shell state
  changes do not re-render it, and the keyboard shortcut listener is attached once instead of on
  every render.

## [0.1.1] - 2026-12-16

### Fixed

- `schemas/scenarios.schema.json` now allows plugin-specific top-level dataset fields (such as
  `account`, `rates` and `games`) alongside `scenarios`.
- Navigation items accept icon name strings in addition to icon components; string names are
  resolved against the SDK icon registry at render time so custom icons from
  `definePreview({ sdk: { icons } })` work in navigation.
- `apiBase` values with trailing slashes are normalized during config loading (except `/`),
  preventing double-slash routes in dev, static and Python backends.
- Documentation now states accurately that static-mode interception covers `window.open` calls
  under `apiBase` rather than regular link navigations.

## [0.1.0] - 2026-12-16

### Added

- Initial public release of the Hermes plugin preview framework and CLI.
- `hermes-preview dev`, `hermes-preview build` and `hermes-preview init` commands with shared
  argument parsing, config/dataset loading, esbuild dev server with live reload and API proxy,
  static GitHub Pages build, and scoped scaffolding.
- Dev server watch support: edits to `preview/config.json` and `preview/scenarios.json` rebuild the
  bundle and reload the browser; edits to the Python backend adapter restart the backend; an
  unexpectedly exited backend is restarted automatically with clear console errors and bounded
  backoff.
- `hermes-preview dev --verbose` logging for proxied API requests, backend listening/restart
  details and preview reload events.
- Browser runtime entry and Storybook-style shell with themes, 14 locales, scenarios, viewport
  presets, zoom, keyboard shortcuts and persisted URL/localStorage preferences.
- Hermes `nous` light/dark theme tokens, comprehensive `@hermes/plugin-sdk` mock primitives and
  Codicon font icon support.
- Static backend engine with `defineStaticBackend`, `PreviewApiError`, `reply` download/bytes/
  status responses, localStorage state envelope with versioned migration, and scenario reset.
- Shared Python 3.11+ dev backend runner (`python -m hermes_preview`) with prefix stripping,
  JSON parsing, structured errors, `FileResponse` downloads and `create_backend(context)`
  adapter contract.
- TypeScript declarations in `types/index.d.ts` (with `types` and conditional `exports` in
  `package.json`, plus `npm run typecheck` and a CI step).
- JSON Schemas for `preview/config.json` and `preview/scenarios.json` under `schemas/`; `init`
  templates now include the config `$schema` reference.
- Bundled `hermes-plugin-preview` agent skill under `skills/` (workflow checklist, references,
  and Cursor/Copilot rule templates) and `hermes-preview init --agents` to scaffold
  `.claude/skills/hermes-plugin-preview/`, `.cursor/rules/hermes-plugin-preview.mdc` and
  `.github/instructions/hermes-plugin-preview.instructions.md` into a plugin non-destructively.
- Documentation `docs/ai-agents.md`; `skills/` is included in the published package.
- Contributor and community documentation: `CONTRIBUTING.md`, `SECURITY.md`,
  `CODE_OF_CONDUCT.md`, `SUPPORT.md`, issue templates and a pull request template.
- `.editorconfig`, `.gitattributes`, package keywords/homepage/bugs metadata and inclusion of
  docs and community files in the published package.
- Sample fixture plugin, Node and Python test suites, ESLint/Prettier gates and CI workflow
  covering Node 20/22 and Python 3.11/3.13.

### Changed

- Refactored the codebase into focused modules without changing public APIs: browser runtime
  helpers under `src/browser/runtime/` (`rest.js`, `open-interception.js`, `services/`); SDK split
  under `src/browser/sdk/` (`index.js` facade + `configureSdk`, `icons.js`, `i18n.js`, `query.js`,
  `host.js`, `primitives.js`, `overlays.js`, `constants.js`) with generic hooks, atoms and
  utilities under `src/browser/core/`; static backend contract in
  `src/browser/static/backend.js` with the engine in `engine.js` and downloads in `downloads.js`;
  shell controls and preferences in `src/browser/shell/controls.js` and `preferences.js`; CLI split
  into `src/cli/run.mjs`, `args.mjs`, `commands/`, `dev/` (`backend.mjs`, `backend-manager.mjs`,
  `handler.mjs`, `http.mjs`, `file-watcher.mjs`), `framework/` (`assets.mjs`, `bundle.mjs`,
  `page.mjs`, `paths.mjs`) and `project/` (`config.mjs`, `manifest.mjs`, `templates.mjs`); Python
  adapter loading moved to `src/python/hermes_preview/loader.py`.
- Reorganized files into layer/feature subfolders: browser modules under `core/`, `runtime/`
  (with `services/`), `sdk/`, `shell/`, `static/` and `styles/`; CLI modules under `commands/`,
  `dev/`, `framework/` and `project/`; tests mirror the layout in `tests/browser/`,
  `tests/cli/`, `tests/repo/` and `tests/python/`. Public package exports are unchanged.
- Added `docs/architecture.md` and linked it from the README, CONTRIBUTING and SUPPORT docs.
- Added `AGENTS.md` and `CLAUDE.md` with repository guidance for AI coding agents.
- Restructured the README into a concise overview and moved the detailed reference into
  `docs/` (`browser-api.md`, `configuration.md`, `python-backend.md`, `cli.md`, `migration.md`,
  `releasing.md`).
