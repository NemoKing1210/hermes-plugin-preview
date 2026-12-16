"""Adapter module loading for the Hermes plugin preview runner."""

from __future__ import annotations

import importlib
import importlib.util
import sys
from pathlib import Path
from types import ModuleType
from typing import Any

from .adapter import BackendContext


def _candidate_adapter_files(module_name: str, context: BackendContext) -> list[Path]:
    parts = module_name.split(".")
    candidates: list[Path] = []
    if len(parts) == 2 and parts[0] == "preview":
        candidates.append(context.preview_dir / f"{parts[1]}.py")
    candidates.append(context.plugin_root.joinpath(*parts).with_suffix(".py"))
    return candidates


def _ensure_parent_packages(module_name: str, path: Path) -> None:
    parts = module_name.split(".")
    if len(parts) < 2:
        return
    file_parent = path.parent
    depth = len(parts) - 2
    for index in range(depth, -1, -1):
        prefix = ".".join(parts[: index + 1])
        package_dir = file_parent
        for _ in range(depth - index):
            package_dir = package_dir.parent
        if prefix not in sys.modules:
            package = ModuleType(prefix)
            package.__path__ = [str(package_dir)]
            package.__package__ = prefix
            sys.modules[prefix] = package


def _load_module_from_path(module_name: str, path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(module_name, path)
    if spec is None or spec.loader is None:
        raise ImportError(f"Could not load adapter module {module_name} from {path}")
    _ensure_parent_packages(module_name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    try:
        spec.loader.exec_module(module)
    except Exception:
        sys.modules.pop(module_name, None)
        raise
    return module


def load_backend(module_name: str, context: BackendContext) -> Any:
    """Import ``module_name`` and return ``module.create_backend(context)``.

    Falls back to loading the adapter file directly from the plugin preview
    directory when normal import fails (for example when a ``preview`` namespace
    package is shadowed elsewhere on ``sys.path``).
    """
    if not isinstance(module_name, str) or not module_name.strip():
        raise ValueError("Adapter module name must be a non-empty string")

    module: ModuleType | None = None
    try:
        module = importlib.import_module(module_name)
    except ModuleNotFoundError as exc:
        missing = exc.name or ""
        if missing != module_name and not module_name.startswith(f"{missing}."):
            raise
        for candidate in _candidate_adapter_files(module_name, context):
            if candidate.is_file():
                module = _load_module_from_path(module_name, candidate)
                break
        if module is None:
            raise

    factory = getattr(module, "create_backend", None)
    if not callable(factory):
        raise RuntimeError(
            f"Adapter module '{module_name}' must define a create_backend(context) factory"
        )
    return factory(context)
