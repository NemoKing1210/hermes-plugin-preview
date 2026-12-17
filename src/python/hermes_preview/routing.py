"""Optional method + path-template router for Python preview backends."""

from __future__ import annotations

import re
from collections.abc import Callable
from typing import Any
from urllib.parse import unquote

from .errors import PreviewError

Handler = Callable[..., Any]


def _compile_template(path: str) -> re.Pattern[str]:
    parts = []
    last = 0
    for match in re.finditer(r"\{([A-Za-z_][A-Za-z0-9_]*)\}", path):
        parts.append(re.escape(path[last : match.start()]))
        name = match.group(1)
        parts.append(f"(?P<{name}>[^/]+)")
        last = match.end()
    parts.append(re.escape(path[last:]))
    return re.compile("^" + "".join(parts) + "$")


class Router:
    """Map ``(method, path)`` requests to handler callables with path params."""

    def __init__(self) -> None:
        self._routes: list[tuple[str, re.Pattern[str], Handler]] = []

    def add(self, method: str, path: str, handler: Handler) -> None:
        upper = str(method or "GET").upper()
        if not isinstance(path, str) or not path.startswith("/"):
            raise ValueError("Router path must start with '/'")
        if not callable(handler):
            raise ValueError("Router handler must be callable")
        pattern = _compile_template(path)
        for existing_method, existing_pattern, _ in self._routes:
            if existing_method == upper and existing_pattern.pattern == pattern.pattern:
                raise ValueError(f"Duplicate route {upper} {path}")
        self._routes.append((upper, pattern, handler))

    def get(self, path: str, handler: Handler) -> None:
        self.add("GET", path, handler)

    def post(self, path: str, handler: Handler) -> None:
        self.add("POST", path, handler)

    def put(self, path: str, handler: Handler) -> None:
        self.add("PUT", path, handler)

    def delete(self, path: str, handler: Handler) -> None:
        self.add("DELETE", path, handler)

    def match(self, method: str, path: str) -> tuple[Handler, dict[str, str]] | None:
        upper = str(method or "GET").upper()
        for route_method, pattern, handler in self._routes:
            if route_method != upper:
                continue
            found = pattern.match(path)
            if not found:
                continue
            params = {key: unquote(value) for key, value in found.groupdict().items()}
            return handler, params
        return None

    def dispatch(
        self,
        method: str,
        path: str,
        query: dict[str, list[str]],
        body: object,
    ) -> object:
        matched = self.match(method, path)
        if matched is None:
            raise PreviewError("not_found", status=404)
        handler, params = matched
        return handler(query=query, body=body, **params)
