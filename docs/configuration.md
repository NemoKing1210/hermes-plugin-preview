# Configuration

## `preview/config.json`

`preview/config.json` is optional; every field has a default derived from the plugin manifest.
The plugin id is read from `plugin.yaml` (`name`) or `package.json` (`name`).

For editor validation and autocomplete, reference the package schema:

```json
{ "$schema": "../node_modules/@nemoking/hermes-plugin-preview/schemas/config.schema.json" }
```

`hermes-preview init` writes this `$schema` field by default. `scenarios.json` has a companion
schema at `schemas/scenarios.schema.json`.

| Field          | Default                                                              | Purpose                                                                                                                                                                                                                |
| -------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `$schema`      | none                                                                 | Optional editor schema reference; ignored at runtime.                                                                                                                                                                  |
| `title`        | plugin id                                                            | Shell/page title.                                                                                                                                                                                                      |
| `subtitle`     | `Preview sandbox`                                                    | Second line of the document/browser title (`<title> · <subtitle>`).                                                                                                                                                    |
| `icon`         | `./<basename(iconFile)>`                                             | Icon URL/path used in the preview page.                                                                                                                                                                                |
| `iconFile`     | `docs/assets/plugin-icon.png`, then `desktop/assets/plugin-icon.png` | Relative path to an existing icon file. If neither default exists, configuration fails with a clear error.                                                                                                             |
| `apiBase`      | `/api/plugins/<pluginId>`                                            | API prefix proxied in dev and stripped in the static engine. Trailing slashes are stripped (except `/`).                                                                                                               |
| `storageKey`   | `<pluginId>-preview`                                                 | Shell preference key; backend state is stored at `<storageKey>-backend`.                                                                                                                                               |
| `backend`      | `{ adapter: "preview.backend", command: null }`                      | Optional backend selection/escape hatch (see below).                                                                                                                                                                   |
| `simulation`   | `{ delayMs: 0, rules: [] }`                                          | Simulated latency/fault injection for API requests; rules match API-relative paths (`*` prefix suffix wildcard).                                                                                                       |
| `defaults`     | `{}`                                                                 | Shell preference defaults (theme, accent, width, height, locale, ...); URL overrides storage overrides defaults.                                                                                                       |
| `features`     | all `true`                                                           | Toggle shell control groups/tabs: `canvasWidth`, `canvasHeight`, `zoom`, `background`, `frame`, `windowRadius`, `orientation`, `rtl`, `reducedMotion`, `appearance`, `locale`, `scenario`, `scenarioReset`, `network`. |
| `theme`        | `{ light: {}, dark: {}, accents: [] }`                               | Extra CSS custom-property tokens per color mode (`--theme-` prefixed unless keys start with `--`) and custom accent entries.                                                                                           |
| `viewports`    | standard widths/heights                                              | Custom `widths` and `heights` preset arrays (`{ id, label?, value, hint? }`).                                                                                                                                          |
| `pseudoLocale` | `false`                                                              | Adds an `en-XA` pseudo-locale selector that accents English strings and preserves `{placeholders}`.                                                                                                                    |

### `backend` object

- `adapter` — Python module name loaded by the dev runner; defaults to `preview.backend`
  (`preview/backend.py`).
- `runtime` — `"python"` (default) runs the Python adapter; `"static"` loads
  `preview/static-backend.js` through esbuild and serves it from a local Node HTTP server with the
  same contract (including `/__preview/clock`, prefix stripping and file-backed state under
  `.preview-data/`), so a plugin can keep one backend implementation for dev and static builds.
- `command` — escape hatch: a non-empty array of strings forming the argv of a custom backend
  process. The CLI appends `--data-dir <dir> --port 0 --scenario <id> --prefix <apiBase>`. The
  process must print `PORT <n>` to stdout once listening (within 15 seconds) and then serve the
  same request contract as the Python runner. When the command is `node -e ...`/`--eval`/`-p`/
  `--print`, the CLI inserts a `--` separator before the appended arguments. The process runs with
  the plugin root as its working directory and the framework Python source directory on
  `PYTHONPATH`.

Use `backend.command` only when the Python adapter is not sufficient; the static build still
requires a `defineStaticBackend` adapter.

### `simulation` object

```json
{
  "simulation": {
    "delayMs": 0,
    "rules": [
      { "path": "/overview", "hang": true },
      { "path": "/integrations/*", "delayMs": 1200, "method": "GET" },
      { "path": "/items", "method": "POST", "status": 503, "code": "offline" }
    ]
  }
}
```

`delayMs` applies to every request unless a matching rule overrides it. A rule needs `path`;
optional `method`, `delayMs`, `hang`, `status` (400–599), `code`, `params` and `detail`. Rules
are inserted as the first REST middleware, so hanging rules keep the request pending for skeleton
previews.

### Example

```json
{
  "$schema": "../node_modules/@nemoking/hermes-plugin-preview/schemas/config.schema.json",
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

## `preview/scenarios.json`

Seed data is shared between the dev Python adapter and the static browser engine. The file is
optional; when absent the dataset is `{ "scenarios": {} }`. If present it must be a JSON object
with a `scenarios` object keyed by scenario id (matching ids declared in `definePreview`). An
optional `$schema` field can point at `schemas/scenarios.schema.json`. Additional top-level keys
(for example plugin-level `account`, `rates` or `games` data) are allowed and passed through to
adapters unchanged:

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
