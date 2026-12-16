"""Non-JSON response types returned by preview backend adapters."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class FileResponse:
    """Download response with an explicit media type and filename."""

    content: bytes | str
    content_type: str
    filename: str
