"""Pluggable StateStore interface with FileStore default (SPEC section 9)."""

from __future__ import annotations

from pathlib import Path
from typing import Protocol, runtime_checkable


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


def build_state_store(backend: str, state_dir: Path) -> StateStore:
    """Create the configured StateStore backend (default: file)."""
    kind = (backend or "file").strip().lower()
    if kind == "file":
        return FileStore(state_dir)
    if kind == "memory":
        return MemoryStore()
    raise ValueError(f"Unsupported STATE_BACKEND: {backend!r}")
