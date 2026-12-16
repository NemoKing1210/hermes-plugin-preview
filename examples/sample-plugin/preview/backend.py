"""Sample Plugin preview backend for the shared Hermes preview runner."""

from __future__ import annotations

import json
from typing import Any

from hermes_preview.adapter import BackendContext, PreviewBackend
from hermes_preview.errors import PreviewError
from hermes_preview.responses import FileResponse


class ConflictError(Exception):
    """Custom duck-typed error: the runner reads ``status`` and ``to_payload()``."""

    status = 409

    def to_payload(self) -> dict[str, Any]:
        return {"code": "conflict", "params": {}, "detail": None}


class SampleBackend(PreviewBackend):
    def __init__(self, context: BackendContext) -> None:
        self.context = context
        self.scenario = "demo"
        self.items: list[dict[str, Any]] = []

    def _scenarios(self) -> dict[str, Any]:
        dataset = self.context.dataset
        if not isinstance(dataset, dict):
            return {}
        scenarios = dataset.get("scenarios")
        return scenarios if isinstance(scenarios, dict) else {}

    def reset(self, scenario: str) -> str | None:
        scenarios = self._scenarios()
        canonical = scenario
        seed = scenarios.get(scenario)
        if not isinstance(seed, dict):
            canonical = "demo" if isinstance(scenarios.get("demo"), dict) else scenario
            seed = scenarios.get(canonical)
        if not isinstance(seed, dict):
            seed = {"items": []}
        raw_items = seed.get("items")
        self.items = (
            [dict(item) for item in raw_items if isinstance(item, dict)]
            if isinstance(raw_items, list)
            else []
        )
        self.scenario = canonical
        return canonical

    def handle(
        self,
        method: str,
        path: str,
        query: dict[str, list[str]],
        body: object,
    ) -> object:
        if method == "GET" and path == "/items":
            return {"items": self.items}

        if method == "POST" and path == "/items":
            name = body.get("name") if isinstance(body, dict) else None
            if not isinstance(name, str) or not name.strip():
                raise PreviewError(
                    "bad_request",
                    status=400,
                    params={"field": "name"},
                    detail="Name required",
                )
            next_id = max(
                (
                    item["id"]
                    for item in self.items
                    if isinstance(item.get("id"), int)
                ),
                default=0,
            ) + 1
            item = {"id": next_id, "name": name.strip()}
            self.items.append(item)
            return {"items": self.items}

        if method == "GET" and path == "/export":
            fmt = query.get("format", ["json"])[0]
            if fmt != "json":
                raise PreviewError(
                    "bad_request",
                    status=400,
                    params={"field": "format"},
                    detail="Unsupported format",
                )
            content = json.dumps({"items": self.items}, ensure_ascii=False, indent=2)
            return FileResponse(
                content=content,
                content_type="application/json",
                filename="items.json",
            )

        if method == "GET" and path == "/boom":
            raise PreviewError(
                "boom",
                status=418,
                params={"x": 1},
                detail="boom detail",
            )

        if method == "GET" and path == "/plugin-error":
            raise ConflictError("conflict")

        if method == "GET" and path == "/crash":
            raise RuntimeError("sample plugin crash")

        if method == "GET" and path == "/health":
            return {"ok": True, "scenario": self.scenario}

        if method == "GET" and path == "/context":
            return {
                "prefix": self.context.prefix,
                "plugin_root": self.context.plugin_root.name,
                "preview_dir": self.context.preview_dir.name,
                "scenarios": sorted(self._scenarios().keys()),
            }

        raise PreviewError("not_found", status=404)


def create_backend(context: BackendContext) -> SampleBackend:
    return SampleBackend(context)
