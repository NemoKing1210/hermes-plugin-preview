"""Python twin of the contract fixture static backend."""

from __future__ import annotations

from hermes_preview.adapter import BackendContext, PreviewBackend
from hermes_preview.errors import PreviewError
from hermes_preview.routing import Router


class ContractBackend(PreviewBackend):
    def __init__(self, context: BackendContext) -> None:
        self.context = context
        self.scenario = "demo"
        self.items: list[dict] = []
        self.router = Router()
        self.router.get("/health", self.health)
        self.router.get("/items", self.list_items)
        self.router.post("/items", self.create_item)
        self.router.delete("/items/{item_id}", self.delete_item)
        self.router.get("/echo", self.echo)
        self.router.get("/now", self.now)

    def health(self, query: dict, body: object) -> dict:
        return {"ok": True, "scenario": self.scenario}

    def list_items(self, query: dict, body: object) -> dict:
        return {"items": [dict(item) for item in self.items]}

    def create_item(self, query: dict, body: object) -> dict:
        name = body.get("name") if isinstance(body, dict) else None
        if not isinstance(name, str) or not name.strip():
            raise PreviewError("bad_request", status=400, params={"field": "name"})
        item = {"id": f"item-{len(self.items) + 1}", "name": name.strip()}
        self.items.append(item)
        return {"item": dict(item)}

    def delete_item(self, query: dict, body: object, item_id: str) -> dict:
        for index, item in enumerate(self.items):
            if item["id"] == item_id:
                self.items.pop(index)
                return {"removed": item_id}
        raise PreviewError("item_not_found", status=404, params={"id": item_id})

    def echo(self, query: dict, body: object) -> dict:
        return {"q": query.get("q", [None])[0], "method": "GET"}

    def now(self, query: dict, body: object) -> dict:
        return {"now": self.context.clock.now().isoformat().replace("+00:00", "Z")}

    def reset(self, scenario: str) -> str:
        scenarios = (self.context.dataset or {}).get("scenarios") or {}
        seed = scenarios.get(scenario) or {"items": []}
        self.items = [dict(item) for item in (seed.get("items") or [])]
        self.scenario = scenario if scenario in scenarios else "demo"
        return self.scenario

    def handle(self, method: str, path: str, query: dict, body: object) -> object:
        return self.router.dispatch(method, path, query, body)


def create_backend(context: BackendContext) -> ContractBackend:
    return ContractBackend(context)
