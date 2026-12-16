"""Adapter contract for the Hermes plugin preview Python runner."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class BackendContext:
    """Immutable context handed to an adapter factory (``create_backend``)."""

    plugin_root: Path
    preview_dir: Path
    data_dir: Path
    prefix: str
    dataset: dict
    # ``dataset`` is the parsed preview/scenarios.json mapping (or ``{"scenarios": {}}``
    # when the file is missing), shaped like ``{"scenarios": {"demo": ...}}``.


class PreviewBackend:
    """Base class for plugin preview backends.

    Adapters may subclass this or provide any object with the same methods.
    ``reset`` may return the canonical scenario id; when it returns ``None`` the
    runner keeps the requested scenario id.
    """

    def reset(self, scenario: str) -> str | None:
        """Seed backend state for ``scenario`` and optionally return its canonical id."""
        raise NotImplementedError

    def handle(
        self,
        method: str,
        path: str,
        query: dict[str, list[str]],
        body: object,
    ) -> object:
        """Handle a request whose ``path`` is relative to the API prefix already stripped."""
        raise NotImplementedError
