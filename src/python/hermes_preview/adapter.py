"""Adapter contract for the Hermes plugin preview Python runner."""

from __future__ import annotations

import threading
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any


class PreviewClock:
    """Mutable simulated clock shared by the runner and a backend adapter."""

    def __init__(self, base_now: Callable[[], datetime] | None = None) -> None:
        self._base_now = base_now or (lambda: datetime.now(UTC))
        self._offset_ms = 0
        self._lock = threading.Lock()

    @property
    def offset_ms(self) -> int:
        with self._lock:
            return self._offset_ms

    def set_offset_ms(self, value: int) -> int:
        try:
            offset = int(value)
        except (TypeError, ValueError):
            offset = 0
        with self._lock:
            self._offset_ms = offset
            return self._offset_ms

    def advance(self, delta_ms: int) -> int:
        with self._lock:
            try:
                delta = int(delta_ms)
            except (TypeError, ValueError):
                delta = 0
            self._offset_ms += delta
            return self._offset_ms

    def reset(self) -> None:
        with self._lock:
            self._offset_ms = 0

    def now(self) -> datetime:
        with self._lock:
            offset = self._offset_ms
        return self._base_now() + timedelta(milliseconds=offset)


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
    clock: PreviewClock = field(default_factory=PreviewClock)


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
