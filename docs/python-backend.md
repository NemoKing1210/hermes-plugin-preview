# Python backend adapter

The dev server runs the real Python backend through a stdlib-only HTTP server (`python -m
hermes_preview`). The plugin supplies an adapter module that creates a backend object handling
API routes.

- [Adapter contract](#adapter-contract)
- [Importable classes](#importable-classes)
- [Error handling](#error-handling)
- [Example adapter](#example-adapter)
- [Python runner CLI](#python-runner-cli)

## Adapter contract

`preview/backend.py` (or the module named by `backend.adapter`) must export:

```python
def create_backend(context: BackendContext) -> PreviewBackend:
    ...
```

`create_backend` receives an immutable `BackendContext` dataclass:

| Field         | Type           | Description                                                                            |
| ------------- | -------------- | -------------------------------------------------------------------------------------- |
| `plugin_root` | `Path`         | Absolute plugin root. Plugin root and `plugin_root/dashboard` are added to `sys.path`. |
| `preview_dir` | `Path`         | Absolute `preview/` directory.                                                         |
| `data_dir`    | `Path`         | Absolute persistent data directory (`.preview-data/` for dev).                         |
| `prefix`      | `str`          | `apiBase` prefix (for example `/api/plugins/sample-plugin`).                           |
| `dataset`     | `dict`         | Parsed `preview/scenarios.json`, default `{"scenarios": {}}`.                          |
| `clock`       | `PreviewClock` | Simulated clock (`clock.now()`) controlled by `POST /__preview/clock`.                 |

The returned backend implements `PreviewBackend` (subclass it or provide the same methods; both
may be `async` — the runner awaits awaitable return values):

- `reset(scenario: str) -> str | None` — seed state for `scenario`. Return a canonical scenario
  id to tell the runner which scenario is active, or `None`/empty to keep the requested id.
- `handle(method: str, path: str, query: dict[str, list[str]], body: object) -> object` — handle
  one request. `path` is relative to `prefix` with the prefix already stripped. Return a
  JSON-serializable value or a `FileResponse`; raise `PreviewError` for structured errors.
- Optional `Router` from `hermes_preview.routing`: `router.get("/items/{id}", handler)` maps methods
  and `{name}` path segments; handlers receive keyword args `query`, `body` and path params, and
  `router.dispatch(method, path, query, body)` matches the `handle` signature (404 `not_found`
  when nothing matches).

## Importable classes

Importable from `hermes_preview` (also from submodules `hermes_preview.adapter`, `.errors`,
`.responses`):

- `BackendContext` — context dataclass above.
- `PreviewBackend` — base class with `reset` and `handle`.
- `PreviewClock` — mutable simulated clock (`now()`, `offset_ms`, `set_offset_ms(ms)`,
  `advance(ms)`, `reset()`), exposed as `context.clock`; `POST /__preview/clock` accepts
  `{ "offsetMs": number }` or `{ "advanceMs": number }` and returns `{ "offsetMs": number }`.
- `PreviewError(code, status=400, params=None, detail=None)` — becomes a JSON HTTP response
  `{ "code": code, "params": params or {}, "detail": detail }` with `status`.
- `FileResponse(content, content_type, filename)` — sends the content (str is UTF-8 encoded) as an
  attachment with `Content-Disposition: attachment; filename="..."`.

## Error handling

Any exception object exposing an integer `status` attribute and a `to_payload()` method returning
a dict is also serialized as a structured error. Invalid JSON request bodies become
`PreviewError("bad_request", status=400)`; unexpected exceptions become
`{ "code": "unknown", "params": {}, "detail": null }` with status 500.

## Example adapter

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

## Python runner CLI

The dev server spawns `python -m hermes_preview` with (also runnable directly):

```text
python -m hermes_preview --plugin-root <dir> --preview-dir <dir> --adapter preview.backend \
  --data-dir <dir> --port <n> --scenario <demo> --prefix <apiBase>
```

Flags:

| Flag            | Default                      | Description                       |
| --------------- | ---------------------------- | --------------------------------- |
| `--plugin-root` | required                     | Absolute plugin root              |
| `--preview-dir` | `<plugin-root>/preview`      | Preview directory                 |
| `--adapter`     | `preview.backend`            | Adapter module name               |
| `--data-dir`    | required, created if missing | Persistent data directory         |
| `--port`        | `0`                          | Port; `0` picks an ephemeral port |
| `--scenario`    | `demo`                       | Initial scenario                  |
| `--prefix`      | required                     | `apiBase` prefix                  |

The runner adds the plugin root and plugin `dashboard/` to `sys.path`, imports the adapter module
(falling back to loading adapter files directly from the preview directory or plugin root when
import is shadowed), calls `create_backend`, resets the initial scenario, starts a threaded
stdlib HTTP server bound to `127.0.0.1`, and prints `PORT <n>` on stdout. It is stdlib-only and
requires Python >= 3.11.

The runner strips `--prefix` before calling `handle`, parses query strings as
`dict[str, list[str]]`, parses JSON bodies for `POST`/`PUT`/`PATCH`/`DELETE`, and serves:

- `GET /__preview/ping`
- `GET /__preview/state` → `{ "scenario": ... }`
- `POST /__preview/reset` — scenario from JSON body/query, calls `reset`, returns
  `{ "ok": true, "scenario": ... }`
- `OPTIONS` requests return 204 with permissive CORS headers.
