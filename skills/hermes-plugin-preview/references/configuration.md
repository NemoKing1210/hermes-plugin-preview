# Configuration

## `preview/config.json`

Optional; defaults derive from `plugin.yaml` (`name`) or `package.json` (`name`).

| Field        | Default                                                              | Purpose                                                              |
| ------------ | -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `$schema`    | none                                                                 | Optional editor schema reference; ignored at runtime                 |
| `title`      | plugin id                                                            | Shell/page title                                                     |
| `subtitle`   | `Preview sandbox`                                                    | Browser title suffix (`<title> · <subtitle>`)                        |
| `icon`       | `./<basename(iconFile)>`                                             | Icon URL/path used in the preview page                               |
| `iconFile`   | `docs/assets/plugin-icon.png`, then `desktop/assets/plugin-icon.png` | Existing icon file; config fails if missing                          |
| `apiBase`    | `/api/plugins/<pluginId>`                                            | API prefix proxied in dev and stripped in static mode; trailing slashes stripped (except `/`) |
| `storageKey` | `<pluginId>-preview`                                                 | Shell preference key; backend state stores at `<storageKey>-backend` |
| `backend`    | `{ "adapter": "preview.backend", "command": null }`                  | Dev backend selection/escape hatch                                   |

### `backend`

- `adapter` — Python module loaded by the dev runner (default `preview.backend` → `preview/backend.py`).
- `command` — optional argv array for a custom backend process. The CLI appends
  `--data-dir <dir> --port 0 --scenario <id> --prefix <apiBase>`. It must print `PORT <n>` to
  stdout within 15 seconds and serve the same HTTP contract as the Python runner. Prefer the
  Python adapter unless the plugin truly needs another runtime; the static build still requires
  `defineStaticBackend`.

Use the bundled schema for editor validation
(`../node_modules/@nemoking/hermes-plugin-preview/schemas/config.schema.json`);
`hermes-preview init` adds the `$schema` field automatically. Scenarios use
`schemas/scenarios.schema.json`.

Example:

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

Optional shared seed data passed to both adapters as `dataset` / `context.dataset`. Must be an
object with a `scenarios` object keyed by scenario ids matching `definePreview.scenarios`.
Additional top-level keys (for example `account`, `rates` or `games`) are allowed and passed
through to adapters unchanged:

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

The framework never interprets domain content. Adapters clone a scenario seed into their own
state and should not duplicate seed records in code.
