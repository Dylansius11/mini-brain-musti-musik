"""Hosted state storage and backend selection without network access."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest

import brain.state as state
from brain.state import FileStore, MemoryStore, UpstashStore, build_state_store


def test_upstash_commands_and_paginated_list() -> None:
    commands: list[list[str]] = []

    def handle(request: httpx.Request) -> httpx.Response:
        assert request.method == "POST"
        assert str(request.url) == "https://redis.example/"
        assert request.headers["authorization"] == "Bearer test-token"
        command = json.loads(request.content)
        commands.append(command)
        results = {
            ("GET", "shared:missing"): None,
            ("GET", "shared:item"): "value",
            ("SET", "shared:item", "value"): "OK",
            ("DEL", "shared:item"): 1,
            ("SCAN", "0", "MATCH", "shared:dir/*"): ["12", ["shared:dir/b"]],
            ("SCAN", "12", "MATCH", "shared:dir/*"): [
                "0", ["shared:dir/a", "shared:dir/b"]
            ],
        }
        return httpx.Response(200, json={"result": results[tuple(command)]})

    store = UpstashStore(
        "https://redis.example", "test-token", prefix="shared:",
        transport=httpx.MockTransport(handle),
    )
    assert store.get("missing") is None
    store.put("item", "value")
    assert store.get("item") == "value"
    store.delete("item")
    assert store.list("dir/") == ["dir/a", "dir/b"]
    assert commands[-2:] == [
        ["SCAN", "0", "MATCH", "shared:dir/*"],
        ["SCAN", "12", "MATCH", "shared:dir/*"],
    ]


@pytest.mark.parametrize(
    "response", [httpx.Response(503), httpx.Response(200, json={"error": "bad command"})]
)
def test_upstash_errors_are_clear(response: httpx.Response) -> None:
    store = UpstashStore(
        "https://redis.example", "test-token", transport=httpx.MockTransport(lambda _: response)
    )
    with pytest.raises(RuntimeError, match="Upstash"):
        store.get("item")


def test_auto_backend_selection(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    for name in (
        "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL",
        "KV_REST_API_TOKEN", "VERCEL",
    ):
        monkeypatch.delenv(name, raising=False)
    local_dir = tmp_path / "local"
    vercel_dir = tmp_path / "vercel"
    monkeypatch.setattr(state, "VERCEL_STATE_DIR", vercel_dir)
    local = build_state_store("auto", local_dir)
    assert isinstance(local, FileStore) and local.base_dir == local_dir
    monkeypatch.setenv("VERCEL", "1")
    vercel = build_state_store("auto", local_dir)
    assert isinstance(vercel, FileStore) and vercel.base_dir == vercel_dir
    monkeypatch.setenv("UPSTASH_REDIS_REST_URL", "https://redis.example")
    monkeypatch.setenv("UPSTASH_REDIS_REST_TOKEN", "test-token")
    assert isinstance(build_state_store("auto", local_dir), UpstashStore)
    assert isinstance(build_state_store("upstash", local_dir), UpstashStore)
    assert isinstance(build_state_store("file", local_dir), FileStore)
    assert isinstance(build_state_store("memory", local_dir), MemoryStore)
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL")
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN")
    monkeypatch.setenv("KV_REST_API_URL", "https://redis.example")
    monkeypatch.setenv("KV_REST_API_TOKEN", "test-token")
    assert isinstance(build_state_store("auto", local_dir), UpstashStore)
    monkeypatch.delenv("KV_REST_API_TOKEN")
    with pytest.raises(RuntimeError, match="URL and token"):
        build_state_store("upstash", local_dir)
    with pytest.raises(ValueError, match="auto, upstash, file, or memory"):
        build_state_store("invalid", local_dir)
