"""Pluggable StateStore implementations for runtime state."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Protocol, runtime_checkable

import httpx

VERCEL_STATE_DIR = Path("/tmp/brain-state")


@runtime_checkable
class StateStore(Protocol):
    """Key-value text storage interface for all runtime state writes."""

    def get(self, key: str) -> str | None:
        ...

    def put(self, key: str, value: str) -> None:
        ...

    def list(self, prefix: str = "") -> list[str]:
        ...

    def delete(self, key: str) -> None:
        ...


class FileStore:
    """Default local filesystem implementation backed by data/state/."""

    def __init__(self, base_dir: Path) -> None:
        self.base_dir = base_dir.resolve()

    def _resolve(self, key: str) -> Path:
        clean = key.strip().lstrip("/\\")
        if not clean or ".." in Path(clean).parts:
            raise ValueError(f"Invalid state key: {key!r}")
        target = (self.base_dir / clean).resolve()
        if self.base_dir not in target.parents and target != self.base_dir:
            raise ValueError(f"State key escapes base directory: {key!r}")
        return target

    def get(self, key: str) -> str | None:
        path = self._resolve(key)
        if not path.is_file():
            return None
        return path.read_text(encoding="utf-8")

    def put(self, key: str, value: str) -> None:
        path = self._resolve(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(value, encoding="utf-8")

    def list(self, prefix: str = "") -> list[str]:
        if not self.base_dir.exists():
            return []
        keys: list[str] = []
        for path in self.base_dir.rglob("*"):
            if not path.is_file() or path.name == ".gitkeep":
                continue
            rel = path.relative_to(self.base_dir).as_posix()
            if rel.startswith(prefix):
                keys.append(rel)
        return sorted(keys)

    def delete(self, key: str) -> None:
        path = self._resolve(key)
        if path.is_file():
            path.unlink()


class MemoryStore:
    """In-memory StateStore implementation for tests or ephemeral runtimes."""

    def __init__(self) -> None:
        self._data: dict[str, str] = {}

    def get(self, key: str) -> str | None:
        return self._data.get(key)

    def put(self, key: str, value: str) -> None:
        self._data[key] = value

    def list(self, prefix: str = "") -> list[str]:
        return sorted(k for k in self._data if k.startswith(prefix))

    def delete(self, key: str) -> None:
        self._data.pop(key, None)


class UpstashStore:
    """Text storage using the Upstash Redis REST API."""

    def __init__(
        self,
        url: str,
        token: str,
        prefix: str = "brain:",
        *,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        if not url or not token:
            raise RuntimeError("Upstash REST URL and token are required for STATE_BACKEND=upstash")
        self.prefix = prefix
        self.client = httpx.Client(
            base_url=url.rstrip("/") + "/",
            headers={"Authorization": f"Bearer {token}"},
            timeout=5.0,
            transport=transport,
        )

    def _command(self, *args: str) -> object:
        try:
            response = self.client.post("", json=list(args))
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPError as exc:
            raise RuntimeError("Upstash Redis REST request failed") from exc
        except ValueError as exc:
            raise RuntimeError("Upstash Redis REST returned invalid JSON") from exc
        if not isinstance(data, dict) or "error" in data or "result" not in data:
            error = (
                data.get("error", "invalid response")
                if isinstance(data, dict)
                else "invalid response"
            )
            raise RuntimeError(f"Upstash Redis error: {error}")
        return data["result"]

    def get(self, key: str) -> str | None:
        result = self._command("GET", self.prefix + key)
        if result is not None and not isinstance(result, str):
            raise RuntimeError("Upstash Redis returned an invalid GET result")
        return result

    def put(self, key: str, value: str) -> None:
        self._command("SET", self.prefix + key, value)

    def delete(self, key: str) -> None:
        self._command("DEL", self.prefix + key)

    def list(self, prefix: str = "") -> list[str]:
        full_prefix = self.prefix + prefix
        pattern = "".join("\\" + char if char in r"\*?[]" else char for char in full_prefix)
        cursor = "0"
        keys: set[str] = set()
        while True:
            result = self._command("SCAN", cursor, "MATCH", pattern + "*")
            if (
                not isinstance(result, list)
                or len(result) != 2
                or not isinstance(result[1], list)
                or not all(isinstance(key, str) for key in result[1])
            ):
                raise RuntimeError("Upstash Redis returned an invalid SCAN result")
            cursor = str(result[0])
            keys.update(key[len(self.prefix) :] for key in result[1] if key.startswith(full_prefix))
            if cursor == "0":
                return sorted(keys)


def build_state_store(backend: str, state_dir: Path) -> StateStore:
    """Create the configured StateStore backend."""
    kind = (backend or "file").strip().lower()
    url = os.getenv("UPSTASH_REDIS_REST_URL") or os.getenv("KV_REST_API_URL")
    token = os.getenv("UPSTASH_REDIS_REST_TOKEN") or os.getenv("KV_REST_API_TOKEN")
    if kind == "auto":
        if url and token:
            return UpstashStore(url, token)
        return FileStore(VERCEL_STATE_DIR if "VERCEL" in os.environ else state_dir)
    if kind == "upstash":
        return UpstashStore(url or "", token or "")
    if kind == "file":
        return FileStore(state_dir)
    if kind == "memory":
        return MemoryStore()
    raise ValueError(
        f"Unsupported STATE_BACKEND: {backend!r}; expected auto, upstash, file, or memory"
    )
