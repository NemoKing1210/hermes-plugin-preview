"""Stdlib HTTP server for the Hermes plugin preview runner."""

from __future__ import annotations

import asyncio
import inspect
import json
import sys
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse

from .adapter import PreviewClock
from .errors import PreviewError
from .loader import load_backend
from .responses import FileResponse


def _resolve(value: Any) -> Any:
    if not inspect.isawaitable(value):
        return value

    async def _await() -> Any:
        return await value

    return asyncio.run(_await())


class PreviewHandler(BaseHTTPRequestHandler):
    server_version = "HermesPreview/1.0"

    def log_message(self, fmt: str, *args: Any) -> None:
        if getattr(self.server, "verbose", False):
            sys.stderr.write("[api] " + (fmt % args) + "\n")

    def _read_body(self) -> object:
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        raw = self.rfile.read(length) if length > 0 else b""
        if not raw:
            return None
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            raise PreviewError("bad_request", status=400) from None

    def _send(
        self,
        status: int,
        content_type: str,
        body: bytes,
        extra_headers: dict[str, str] | None = None,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS")
        for key, value in (extra_headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def _send_json(self, status: int, payload: object) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send(status, "application/json; charset=utf-8", body)

    def do_OPTIONS(self) -> None:
        self._send(204, "text/plain", b"")

    def _dispatch(self, method: str) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)
        try:
            body = (
                self._read_body()
                if method in ("POST", "PUT", "PATCH", "DELETE")
                else None
            )
            if path == "/__preview/ping":
                self._send_json(200, {"ok": True})
                return
            if path == "/__preview/clock" and method == "POST":
                data = body if isinstance(body, dict) else {}
                clock = getattr(self.server, "clock", None)
                if clock is None:
                    clock = getattr(getattr(self.server, "backend", None), "clock", None)
                    self.server.clock = clock
                if clock is None:
                    clock = PreviewClock()
                    self.server.clock = clock
                if "offsetMs" in data:
                    value = data.get("offsetMs")
                    if isinstance(value, bool) or not isinstance(value, (int, float)):
                        self._send_json(
                            400,
                            {"code": "bad_request", "params": {"field": "offsetMs"}, "detail": None},
                        )
                        return
                    clock.set_offset_ms(int(value))
                elif "advanceMs" in data:
                    value = data.get("advanceMs")
                    if isinstance(value, bool) or not isinstance(value, (int, float)):
                        self._send_json(
                            400,
                            {"code": "bad_request", "params": {"field": "advanceMs"}, "detail": None},
                        )
                        return
                    clock.advance(int(value))
                else:
                    self._send_json(400, {"code": "bad_request", "params": {}, "detail": None})
                    return
                self._send_json(200, {"offsetMs": clock.offset_ms})
                return
            if path == "/__preview/state" and method == "GET":
                self._send_json(200, {"scenario": self.server.scenario})
                return
            if path == "/__preview/reset" and method == "POST":
                scenario = None
                if isinstance(body, dict):
                    scenario = body.get("scenario")
                if not scenario:
                    scenario = query.get("scenario", [None])[0]
                if not scenario:
                    scenario = self.server.scenario
                requested = str(scenario)
                with self.server.state_lock:
                    result = _resolve(self.server.backend.reset(requested))
                    self.server.scenario = (
                        result if isinstance(result, str) and result else requested
                    )
                    current = self.server.scenario
                self._send_json(200, {"ok": True, "scenario": current})
                return

            prefix = str(self.server.prefix).rstrip("/") or "/"
            if prefix == "/":
                rel = path or "/"
            elif path == prefix:
                rel = "/"
            elif path.startswith(prefix + "/"):
                rel = path[len(prefix) :] or "/"
            else:
                self._send_json(
                    404, {"code": "not_found", "params": {}, "detail": None}
                )
                return
            if not rel.startswith("/"):
                rel = "/" + rel

            result = _resolve(self.server.backend.handle(method, rel, query, body))
            if isinstance(result, FileResponse):
                content = (
                    result.content.encode("utf-8")
                    if isinstance(result.content, str)
                    else result.content
                )
                self._send(
                    200,
                    result.content_type,
                    content,
                    {"Content-Disposition": f'attachment; filename="{result.filename}"'},
                )
                return
            self._send_json(200, result)
        except PreviewError as exc:
            self._send_json(exc.status, exc.to_payload())
        except Exception as exc:  # noqa: BLE001
            if self._send_structured_error(exc):
                return
            traceback.print_exc()
            self._send_json(500, {"code": "unknown", "params": {}, "detail": None})

    def _send_structured_error(self, exc: BaseException) -> bool:
        payload_fn = getattr(exc, "to_payload", None)
        status = getattr(exc, "status", None)
        if not callable(payload_fn) or not isinstance(status, int):
            return False
        try:
            payload = payload_fn()
        except Exception:  # noqa: BLE001
            return False
        if not isinstance(payload, dict):
            return False
        self._send_json(status, payload)
        return True

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_POST(self) -> None:
        self._dispatch("POST")

    def do_PUT(self) -> None:
        self._dispatch("PUT")

    def do_PATCH(self) -> None:
        self._dispatch("PATCH")

    def do_DELETE(self) -> None:
        self._dispatch("DELETE")


def create_server(
    host: str,
    port: int,
    prefix: str,
    backend: Any,
    scenario: str,
) -> tuple[ThreadingHTTPServer, int]:
    """Create a threaded preview HTTP server bound to ``host`` and ``port``."""
    server = ThreadingHTTPServer((host, port), PreviewHandler)
    server.daemon_threads = True
    server.backend = backend
    server.clock = getattr(backend, "clock", None) or getattr(
        getattr(backend, "context", None), "clock", None
    ) or PreviewClock()
    server.prefix = prefix
    server.scenario = scenario
    server.state_lock = threading.Lock()
    server.verbose = False
    resolved_port = int(server.server_address[1])
    return server, resolved_port
