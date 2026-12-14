"""Contract test for GET /api/health."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from brain.api import create_app


def test_health_matches_fixture() -> None:
    root = Path(__file__).resolve().parents[1]
    expected = json.loads((root / "docs" / "fixtures" / "health.json").read_text(encoding="utf-8"))
    with TestClient(create_app()) as client:
        resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == expected
