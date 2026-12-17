from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src" / "python"))

import pytest

from hermes_preview.errors import PreviewError
from hermes_preview.routing import Router


class RoutedBackend:
    def __init__(self) -> None:
        self.router = Router()
        self.router.get("/items", self.list_items)
        self.router.post("/items", self.create_item)
        self.router.get("/items/{item_id}/freeze", self.freeze)

    def list_items(self, query: dict, body: object) -> object:
        return {"items": [], "q": query.get("q", [None])[0]}

    def create_item(self, query: dict, body: object) -> object:
        return {"created": body}

    def freeze(self, query: dict, body: object, item_id: str) -> object:
        return {"id": item_id}


def test_router_matches_templates_and_decodes_params() -> None:
    router = RoutedBackend().router
    assert router.match("GET", "/items") is not None
    assert router.match("POST", "/items") is not None
    assert router.match("DELETE", "/items") is None
    handler, params = router.match("GET", "/items/a%20b/freeze")
    assert handler is not None
    assert params == {"item_id": "a b"}
    backend = RoutedBackend()
    assert backend.router.dispatch("GET", "/items", {"q": ["x"]}, None) == {
        "items": [],
        "q": "x",
    }
    assert backend.router.dispatch("POST", "/items", {}, {"id": 1}) == {"created": {"id": 1}}
    assert backend.router.dispatch("GET", "/items/a%20b/freeze", {}, None) == {"id": "a b"}
    with pytest.raises(PreviewError) as exc:
        backend.router.dispatch("GET", "/missing", {}, None)
    assert exc.value.status == 404
    assert exc.value.to_payload()["code"] == "not_found"


def test_router_rejects_duplicate_routes() -> None:
    router = Router()
    router.get("/items", lambda query, body: None)
    with pytest.raises(ValueError):
        router.get("/items", lambda query, body: None)
