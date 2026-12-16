"""Structured error type shared with the Python preview runner."""

from __future__ import annotations

from typing import Any


class PreviewError(Exception):
    """Error raised by plugin preview backends to produce a structured HTTP response."""

    def __init__(
        self,
        code: str,
        status: int = 400,
        params: dict[str, Any] | None = None,
        detail: str | None = None,
    ) -> None:
        super().__init__(detail or code)
        self.code = code
        self.status = status
        self.params = params or {}
        self.detail = detail

    def to_payload(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "params": self.params or {},
            "detail": self.detail,
        }
