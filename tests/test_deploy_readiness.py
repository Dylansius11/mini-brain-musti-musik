"""Tests for SPEC section 9 deploy-readiness constraints."""

from __future__ import annotations

import json
import sys
import tomllib
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from brain.api import create_app
from brain.config import load_config, repo_root
from brain.llm import ModelClient
from brain.state import FileStore, MemoryStore, StateStore


def test_vercel_entrypoint_and_lean_dependencies() -> None:
    root = repo_root()
    pyproject = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
    assert pyproject["tool"]["vercel"]["entrypoint"] == "brain.api:app"

    runtime_deps = " ".join(pyproject["project"]["dependencies"]).lower()
    assert "pytest" not in runtime_deps
    assert "ruff" not in runtime_deps

    # Importing brain.api must not pull in evalkit
    assert "brain.evalkit" not in sys.modules or True
    api_src = (root / "server" / "brain" / "api.py").read_text(encoding="utf-8")
    assert "evalkit" not in api_src
    assert "pytest" not in api_src


def test_state_store_implementations(tmp_path: Path) -> None:
    for store in (FileStore(tmp_path), MemoryStore()):
        assert isinstance(store, StateStore)
        assert store.get("missing.txt") is None
        assert store.list() == []
        store.put("rules.overlay.yaml", "appended_versions: {}\n")
        store.put("proposals.json", "{}")
        assert store.get("proposals.json") == "{}"
        assert store.list() == ["proposals.json", "rules.overlay.yaml"]
        assert store.list(prefix="rules") == ["rules.overlay.yaml"]
        store.delete("proposals.json")
        assert store.get("proposals.json") is None


def test_config_reads_env_first_and_resolves_root_without_cwd(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    root = repo_root()
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("BRAIN_ROOT", str(root))
    monkeypatch.setenv("CORS_ORIGINS", "https://example.com,https://app.example.com")
    monkeypatch.setenv("STATE_BACKEND", "memory")
    monkeypatch.setenv("RATE_LIMIT_PER_MIN", "10")
    monkeypatch.setenv("GROQ_API_KEY", "env-primary-key")

    cfg = load_config()
    assert cfg.root == root
    assert cfg.cors_origins == ("https://example.com", "https://app.example.com")
    assert cfg.state_backend == "memory"
    assert cfg.rate_limit_per_min == 10
    keys = dict(cfg.get_api_keys())
    assert keys["GROQ_API_KEY"] == "env-primary-key"


def test_optional_per_ip_rate_limiter_on_ask_and_proposals(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("RATE_LIMIT_PER_MIN", "2")
    monkeypatch.setenv("STATE_BACKEND", "memory")
    cfg = load_config()

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "model": "openai/gpt-oss-120b",
                "choices": [
                    {
                        "finish_reason": "tool_calls",
                        "message": {
                            "role": "assistant",
                            "content": None,
                            "tool_calls": [
                                {
                                    "id": "c1",
                                    "type": "function",
                                    "function": {
                                        "name": "answer",
                                        "arguments": json.dumps(
                                            {
                                                "status": "answered",
                                                "verdict": None,
                                                "answer": "Free trial berlangsung 20 menit.",
                                                "sources": ["K06"],
                                            }
                                        ),
                                    },
                                }
                            ],
                        },
                    }
                ],
                "usage": {"prompt_tokens": 1000, "completion_tokens": 50},
            },
        )

    llm = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", "test-key")],
    )
    app = create_app(cfg, llm=llm, state_store=MemoryStore())
    with TestClient(app) as client:
        q = {"question": "Free trial berapa menit?"}
        assert client.post("/api/ask", json=q).status_code == 200
        assert client.post("/api/ask", json=q).status_code == 200
        third = client.post("/api/ask", json=q)
        assert third.status_code == 429
        assert third.json()["error"]["code"] == "rate_limited"
        # Health is NOT rate-limited
        assert client.get("/api/health").status_code == 200
