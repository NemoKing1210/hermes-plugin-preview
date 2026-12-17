"""Command-line entry point: ``python -m hermes_preview``."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .adapter import BackendContext
from .loader import load_backend
from .server import _resolve, create_server


def _load_dataset(preview_dir: Path) -> dict:
    path = preview_dir / "scenarios.json"
    if not path.is_file():
        return {"scenarios": {}}
    try:
        parsed = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise SystemExit(f"hermes_preview: invalid {path}: {exc}") from None
    if not isinstance(parsed, dict):
        raise SystemExit(f"hermes_preview: invalid {path}: expected a JSON object")
    return parsed


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="hermes_preview",
        description="Hermes plugin preview Python backend runner",
    )
    parser.add_argument("--plugin-root", required=True)
    parser.add_argument("--preview-dir")
    parser.add_argument("--adapter", default="preview.backend")
    parser.add_argument("--data-dir", required=True)
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--scenario", default="demo")
    parser.add_argument("--prefix", required=True)
    args = parser.parse_args(argv)

    plugin_root = Path(args.plugin_root).resolve()
    preview_dir = (
        Path(args.preview_dir).resolve()
        if args.preview_dir
        else (plugin_root / "preview").resolve()
    )
    data_dir = Path(args.data_dir).resolve()
    data_dir.mkdir(parents=True, exist_ok=True)

    for entry in (plugin_root, plugin_root / "dashboard"):
        text = str(entry)
        if text not in sys.path:
            sys.path.insert(0, text)

    dataset = _load_dataset(preview_dir)
    context = BackendContext(
        plugin_root=plugin_root,
        preview_dir=preview_dir,
        data_dir=data_dir,
        prefix=args.prefix,
        dataset=dataset,
    )
    backend = load_backend(args.adapter, context)
    if getattr(backend, "clock", None) is None:
        try:
            backend.clock = context.clock
        except Exception:  # noqa: BLE001
            pass
    canonical = _resolve(backend.reset(args.scenario))
    scenario = (
        canonical
        if isinstance(canonical, str) and canonical
        else args.scenario
    )

    server, port = create_server(
        "127.0.0.1", args.port, args.prefix, backend, scenario
    )
    print(f"PORT {port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
