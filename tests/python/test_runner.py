from __future__ import annotations

import contextlib
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Iterator

FRAMEWORK_ROOT = Path(__file__).resolve().parents[2]
PLUGIN_ROOT = FRAMEWORK_ROOT / "examples" / "sample-plugin"
PYTHON_SRC = FRAMEWORK_ROOT / "src" / "python"
PREFIX = "/api/plugins/sample-plugin"
STARTUP_TIMEOUT = 15.0


def wait_for_port(proc: subprocess.Popen, timeout: float = STARTUP_TIMEOUT) -> int:
    result: dict[str, int] = {}

    def read_stdout() -> None:
        assert proc.stdout is not None
        for line in proc.stdout:
            if line.startswith("PORT "):
                result["port"] = int(line.split()[1])
                return

    reader = threading.Thread(target=read_stdout, daemon=True)
    reader.start()
    reader.join(timeout)

    if "port" in result:
        return result["port"]

    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)
    reader.join(1)
    stderr = proc.stderr.read() if proc.stderr is not None else ""
    raise RuntimeError(f"preview runner did not print PORT: {stderr}")


def wait_for_exit(proc: subprocess.Popen, timeout: float = 5.0) -> None:
    if proc.poll() is not None:
        return
    proc.terminate()
    try:
        proc.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=timeout)


def http_request(
    base: str,
    method: str,
    path: str,
    *,
    body: object = None,
    raw_body: str | bytes | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict[str, str], bytes]:
    request_headers = {"Accept": "application/json"}
    if headers:
        request_headers.update(headers)

    data: bytes | None = None
    if raw_body is not None:
        request_headers.setdefault("Content-Type", "application/json")
        data = raw_body.encode("utf-8") if isinstance(raw_body, str) else raw_body
    elif body is not None:
        request_headers.setdefault("Content-Type", "application/json")
        data = json.dumps(body).encode("utf-8")

    request = urllib.request.Request(
        f"{base}{path}", data=data, headers=request_headers, method=method
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            return (
                response.status,
                {key.lower(): value for key, value in response.headers.items()},
                response.read(),
            )
    except urllib.error.HTTPError as exc:
        return (
            exc.code,
            {key.lower(): value for key, value in exc.headers.items()},
            exc.read(),
        )


def json_body(raw: bytes) -> object:
    return json.loads(raw.decode("utf-8"))


class RunningServer:
    def __init__(self, base: str, prefix: str, proc: subprocess.Popen, data_dir: Path):
        self.base = base
        self.prefix = prefix
        self.proc = proc
        self.data_dir = data_dir

    def request(
        self,
        method: str,
        path: str,
        *,
        body: object = None,
        raw_body: str | bytes | None = None,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict[str, str], bytes]:
        return http_request(
            self.base, method, path, body=body, raw_body=raw_body, headers=headers
        )


@contextlib.contextmanager
def running_server(
    *,
    scenario: str = "demo",
    prefix: str = PREFIX,
    preview_dir: Path | None = None,
) -> Iterator[RunningServer]:
    with tempfile.TemporaryDirectory(prefix="hermes-preview-test-") as temp_dir:
        data_dir = Path(temp_dir) / "data"
        env = os.environ.copy()
        python_path = str(PYTHON_SRC)
        if env.get("PYTHONPATH"):
            python_path = f"{python_path}{os.pathsep}{env['PYTHONPATH']}"
        env["PYTHONPATH"] = python_path

        command = [
            sys.executable,
            "-m",
            "hermes_preview",
            "--plugin-root",
            str(PLUGIN_ROOT),
            "--data-dir",
            str(data_dir),
            "--port",
            "0",
            "--scenario",
            scenario,
            "--prefix",
            prefix,
        ]
        if preview_dir is not None:
            command.extend(["--preview-dir", str(preview_dir)])

        proc = subprocess.Popen(
            command,
            cwd=str(FRAMEWORK_ROOT),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        try:
            port = wait_for_port(proc)
            yield RunningServer(
                f"http://127.0.0.1:{port}", prefix, proc, data_dir
            )
        finally:
            wait_for_exit(proc)


def test_ping_state_and_scenario_reset() -> None:
    with running_server() as server:
        status, headers, raw = server.request("GET", "/__preview/ping")
        assert status == 200
        assert json_body(raw) == {"ok": True}
        assert headers["cache-control"] == "no-store"
        assert headers["access-control-allow-origin"] == "*"

        status, _, raw = server.request("GET", "/__preview/state")
        assert status == 200
        assert json_body(raw) == {"scenario": "demo"}

        status, _, raw = server.request("POST", "/__preview/reset?scenario=empty")
        assert status == 200
        assert json_body(raw) == {"ok": True, "scenario": "empty"}

        status, _, raw = server.request("GET", "/__preview/state")
        assert status == 200
        assert json_body(raw) == {"scenario": "empty"}

        status, _, raw = server.request("GET", f"{PREFIX}/items")
        assert status == 200
        assert json_body(raw) == {"items": []}

        status, _, raw = server.request("GET", f"{PREFIX}/health")
        assert status == 200
        assert json_body(raw) == {"ok": True, "scenario": "empty"}


def test_items_list_query_and_malformed_json() -> None:
    with running_server() as server:
        status, _, raw = server.request("GET", f"{PREFIX}/items")
        assert status == 200
        assert json_body(raw) == {
            "items": [
                {"id": 1, "name": "Alpha"},
                {"id": 2, "name": "Beta"},
            ]
        }

        status, _, raw = server.request("GET", f"{PREFIX}/items?x=1")
        assert status == 200
        assert [item["name"] for item in json_body(raw)["items"]] == ["Alpha", "Beta"]

        status, _, raw = server.request("POST", f"{PREFIX}/items", body={"name": "Gamma"})
        assert status == 200
        payload = json_body(raw)
        assert [item["name"] for item in payload["items"]] == ["Alpha", "Beta", "Gamma"]

        status, _, raw = server.request("GET", f"{PREFIX}/items")
        assert status == 200
        assert [item["name"] for item in json_body(raw)["items"]] == [
            "Alpha",
            "Beta",
            "Gamma",
        ]

        status, _, raw = server.request(
            "POST",
            f"{PREFIX}/items",
            raw_body="{not valid json",
            headers={"Content-Type": "application/json"},
        )
        assert status == 400
        assert json_body(raw) == {"code": "bad_request", "params": {}, "detail": None}


def test_structured_errors_and_unexpected_crash() -> None:
    with running_server() as server:
        status, _, raw = server.request("GET", f"{PREFIX}/boom")
        assert status == 418
        assert json_body(raw) == {
            "code": "boom",
            "params": {"x": 1},
            "detail": "boom detail",
        }

        status, _, raw = server.request("GET", f"{PREFIX}/plugin-error")
        assert status == 409
        assert json_body(raw) == {"code": "conflict", "params": {}, "detail": None}

        status, _, raw = server.request("GET", f"{PREFIX}/crash")
        assert status == 500
        assert json_body(raw) == {"code": "unknown", "params": {}, "detail": None}


def test_export_download_response() -> None:
    with running_server() as server:
        status, headers, raw = server.request("GET", f"{PREFIX}/export?format=json")
        assert status == 200
        assert headers["content-type"] == "application/json"
        assert headers["content-disposition"] == 'attachment; filename="items.json"'
        assert headers["cache-control"] == "no-store"
        payload = json_body(raw)
        assert [item["name"] for item in payload["items"]] == ["Alpha", "Beta"]

        status, _, raw = server.request("GET", f"{PREFIX}/export?format=xml")
        assert status == 400
        assert json_body(raw)["code"] == "bad_request"


def test_unknown_path_and_preflight() -> None:
    with running_server() as server:
        status, headers, raw = server.request("GET", "/other")
        assert status == 404
        assert json_body(raw) == {"code": "not_found", "params": {}, "detail": None}
        assert headers["content-type"].startswith("application/json")
        assert headers["access-control-allow-origin"] == "*"

        status, _, raw = server.request("GET", "/api/plugins/other/items")
        assert status == 404
        assert json_body(raw) == {"code": "not_found", "params": {}, "detail": None}

        status, headers, raw = server.request("OPTIONS", f"{PREFIX}/items")
        assert status == 204
        assert headers["access-control-allow-origin"] == "*"
        assert headers["access-control-allow-headers"] == "Content-Type"
        assert headers["access-control-allow-methods"] == "GET,POST,PUT,DELETE,OPTIONS"
        assert raw == b""


def test_backend_context_values() -> None:
    with running_server() as server:
        status, _, raw = server.request("GET", f"{PREFIX}/context")
        assert status == 200
        assert json_body(raw) == {
            "prefix": PREFIX,
            "plugin_root": "sample-plugin",
            "preview_dir": "preview",
            "scenarios": ["demo", "empty"],
        }
        assert server.data_dir.is_dir()


def test_custom_prefix_and_preview_dir() -> None:
    preview_dir = PLUGIN_ROOT / "preview"
    with running_server(prefix="/custom-prefix", preview_dir=preview_dir) as server:
        status, _, raw = server.request("GET", f"{PREFIX}/items")
        assert status == 404
        assert json_body(raw)["code"] == "not_found"

        status, _, raw = server.request("GET", "/custom-prefix/items")
        assert status == 200
        assert [item["name"] for item in json_body(raw)["items"]] == ["Alpha", "Beta"]

        status, _, raw = server.request("GET", "/custom-prefix/context")
        assert status == 200
        assert json_body(raw)["prefix"] == "/custom-prefix"


def test_runner_clean_stop() -> None:
    started = time.monotonic()
    with running_server() as server:
        status, _, raw = server.request("GET", "/__preview/ping")
        assert status == 200
        assert json_body(raw) == {"ok": True}
        pid = server.proc.pid
    assert time.monotonic() - started < STARTUP_TIMEOUT
    assert server.proc.poll() is not None
    assert pid > 0


def test_preview_clock_unit() -> None:
    sys.path.insert(0, str(PYTHON_SRC))
    from datetime import UTC, datetime

    from hermes_preview.adapter import PreviewClock

    base = datetime(2026, 1, 1, tzinfo=UTC)
    clock = PreviewClock(base_now=lambda: base)
    assert clock.now() == base
    clock.set_offset_ms(60000)
    assert clock.now() == datetime(2026, 1, 1, 0, 1, tzinfo=UTC)
    clock.advance(5000)
    assert clock.now() == datetime(2026, 1, 1, 0, 1, 5, tzinfo=UTC)
    assert clock.offset_ms == 65000
    clock.reset()
    assert clock.now() == base


def test_preview_clock_http_endpoint() -> None:
    with running_server() as server:
        status, _, raw = server.request("POST", "/__preview/clock", body={"offsetMs": 60000})
        assert status == 200
        assert json_body(raw) == {"offsetMs": 60000}
        status, _, raw = server.request("POST", "/__preview/clock", body={"advanceMs": 5000})
        assert status == 200
        assert json_body(raw) == {"offsetMs": 65000}
        status, _, raw = server.request("POST", "/__preview/clock", body={"offsetMs": "nope"})
        assert status == 400
        assert json_body(raw)["code"] == "bad_request"
