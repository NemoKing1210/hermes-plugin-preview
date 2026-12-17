from __future__ import annotations

import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src" / "python"))

from hermes_preview.adapter import BackendContext
from hermes_preview.errors import PreviewError
from hermes_preview.server import create_server


def _backend_context() -> BackendContext:
    return BackendContext(
        plugin_root=__file__,
        preview_dir=__file__,
        data_dir=__file__,
        prefix="/api",
        dataset={"scenarios": {}},
        clock=None,
    )


class AsyncBackend:
    def __init__(self) -> None:
        self.scenario = "demo"

    async def reset(self, scenario: str) -> str:
        self.scenario = scenario
        return scenario

    async def handle(self, method: str, path: str, query: dict, body: object) -> object:
        if method == "GET" and path == "/health":
            return {"ok": True}
        if method == "GET" and path == "/scenario":
            return {"scenario": self.scenario}
        if method == "GET" and path == "/boom":
            raise PreviewError("boom", status=418)
        raise PreviewError("not_found", status=404)


def _serve(backend: object, prefix: str = "/api"):
    server, port = create_server("127.0.0.1", 0, prefix, backend, "demo")
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def _request(port: int, method: str, path: str) -> tuple[int, bytes]:
    import json
    import urllib.error
    import urllib.request

    request = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}",
        data=b"{}" if method == "POST" else None,
        headers={"Content-Type": "application/json"},
        method=method,
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()


def test_async_reset_and_handle_are_awaited() -> None:
    backend = AsyncBackend()
    server, port = _serve(backend)
    try:
        status, raw = _request(port, "POST", "/__preview/reset?scenario=empty")
        assert status == 200
        assert b'"empty"' in raw
        status, raw = _request(port, "GET", "/api/health")
        assert status == 200
        assert b'"ok": true' in raw
        status, raw = _request(port, "GET", "/api/scenario")
        assert status == 200
        assert b'"empty"' in raw
        status, raw = _request(port, "GET", "/api/boom")
        assert status == 418
        assert b'"boom"' in raw
    finally:
        server.shutdown()
        server.server_close()
