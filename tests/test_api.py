"""Contract tests for HTTP API routes against docs/fixtures/*.json (no network)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx
from fastapi.testclient import TestClient

from brain.api import create_app
from brain.config import load_config
from brain.llm import ModelClient
from brain.state import FileStore


def _fixture(name: str) -> Any:
    root = Path(__file__).resolve().parents[1]
    return json.loads((root / "docs" / "fixtures" / name).read_text(encoding="utf-8"))


def _make_client(tmp_path: Path, handler: Any) -> TestClient:
    cfg = load_config()
    llm = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", "test-key")],
    )
    app = create_app(cfg, llm=llm, state_store=FileStore(tmp_path))
    return TestClient(app)


def _dummy_handler(_request: httpx.Request) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"message": {"content": "ok"}}], "usage": {}})


def test_static_data_endpoints_match_fixtures(tmp_path: Path) -> None:
    with _make_client(tmp_path, _dummy_handler) as client:
        assert client.get("/api/health").json() == _fixture("health.json")
        assert client.get("/api/config").json() == _fixture("config.json")
        assert client.get("/api/samples").json() == _fixture("samples.json")
        assert client.get("/api/rules").json() == _fixture("rules.json")
        assert client.get("/api/data/students").json() == _fixture("students.clean.json")

        payments_resp = client.get("/api/data/payments").json()
        expected_payments = _fixture("payments.clean.json")
        assert len(payments_resp["rows"]) == len(expected_payments["rows"])
        for got, want in zip(payments_resp["rows"], expected_payments["rows"], strict=True):
            assert got["id"] == want["id"]
            assert got["match"] == want["match"]
            assert [c["student_id"] for c in got["candidates"]] == [
                c["student_id"] for c in want["candidates"]
            ]


def test_sources_and_match_name_endpoints(tmp_path: Path) -> None:
    with _make_client(tmp_path, _dummy_handler) as client:
        rule_res = client.get("/api/sources/K06")
        assert rule_res.status_code == 200
        assert rule_res.json()["kind"] == "rule"
        assert rule_res.json()["data"]["id"] == "K06"

        student_res = client.get("/api/sources/M09")
        assert student_res.status_code == 200
        payload = student_res.json()
        assert payload["kind"] == "student"
        assert payload["data"]["phone_masked"] == "0812****0109"
        assert "phone" not in payload["data"]
        assert "081200000109" not in json.dumps(payload)

        payment_res = client.get("/api/sources/P01")
        assert payment_res.status_code == 200
        assert payment_res.json()["kind"] == "payment"
        assert payment_res.json()["data"]["match"] == "ambiguous"

        missing = client.get("/api/sources/Z99")
        assert missing.status_code == 404
        assert missing.json()["error"]["code"] == "not_found"

        nm = client.post("/api/data/match-name", json={"name": "Dimas Prakoso"})
        assert nm.status_code == 200
        nm_body = nm.json()
        assert nm_body["kind"] == "name"
        assert nm_body["no_match"] is True
        assert nm_body["near"][0]["id"] == "M05"

        ph = client.post("/api/data/match-name", json={"name": "0812-0000-0109"})
        assert ph.status_code == 200
        ph_body = ph.json()
        assert ph_body["kind"] == "phone"
        assert ph_body["masked"] == "0812****0109"
        assert [s["id"] for s in ph_body["students"]] == ["M09"]
        assert "0812-0000-0109" not in json.dumps(ph_body)
        assert "081200000109" not in json.dumps(ph_body)

        tch = client.post("/api/data/match-name", json={"name": "rina s"})
        assert tch.status_code == 200
        tch_body = tch.json()
        assert tch_body["kind"] == "teacher"
        assert tch_body["teacher"] == {
            "id": "T-RINA",
            "name": "Rina Susanti",
            "display": "Kak Rina",
        }
        assert len(tch_body["students"]) == 9


def test_ask_endpoint_and_rate_limit_503(tmp_path: Path) -> None:
    def ok_handler(_request: httpx.Request) -> httpx.Response:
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
                                    "id": "call_1",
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
                "usage": {"prompt_tokens": 1900, "completion_tokens": 80},
            },
        )

    with _make_client(tmp_path, ok_handler) as client:
        resp = client.post("/api/ask", json={"question": "Free trial berapa menit?"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["answer"]["status"] == "answered"
        assert data["answer"]["sources"] == ["K06"]
        assert data["as_of"] == "2026-12-14"
        assert data["usage"]["tokens_in"] == 1900

        # Invalid request returns 400 error envelope (not 422)
        bad = client.post("/api/ask", json={"question": ""})
        assert bad.status_code == 400
        assert bad.json()["error"]["code"] == "invalid_request"

        # History logged with K19 safety
        history_file = tmp_path / "ask_history.jsonl"
        assert history_file.exists()

    def rate_limited_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            429,
            headers={"retry-after": "30"},
            json={"error": {"message": "Rate limit reached per day (TPD)"}},
        )

    with _make_client(tmp_path, rate_limited_handler) as client:
        rl = client.post("/api/ask", json={"question": "Free trial berapa menit?"})
        assert rl.status_code == 503
        body = rl.json()
        assert body["error"]["code"] == "rate_limited"
        assert body["retry_after_s"] >= 1
