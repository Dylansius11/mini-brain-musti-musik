"""Offline tests for BrainAgent loop, tool calling, validation repair, and K19 masking."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx

from brain.agent import BrainAgent
from brain.config import load_config
from brain.llm import ModelClient
from brain.rules import RulesStore


def _tool_reply(
    name: str,
    args: dict[str, Any],
    *,
    call_id: str = "call_1",
    model: str = "openai/gpt-oss-120b",
) -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "model": model,
            "choices": [
                {
                    "finish_reason": "tool_calls",
                    "message": {
                        "role": "assistant",
                        "content": None,
                        "tool_calls": [
                            {
                                "id": call_id,
                                "type": "function",
                                "function": {
                                    "name": name,
                                    "arguments": json.dumps(args, ensure_ascii=False),
                                },
                            }
                        ],
                    },
                }
            ],
            "usage": {"prompt_tokens": 1800, "completion_tokens": 120},
        },
    )


def test_agent_executes_tool_masks_phone_and_answers(tmp_path: Path) -> None:
    cfg = load_config()
    rules = RulesStore(cfg.data_dir / "rules.yaml", tmp_path / "rules.overlay.yaml")
    step = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal step
        step += 1
        if step == 1:
            return _tool_reply("find_students", {"phone": "0812-0000-0109"}, call_id="c1")
        return _tool_reply(
            "answer",
            {
                "status": "answered",
                "verdict": None,
                "answer": "Nomor 0812-0000-0109 milik Gita Lestari (M09).",
                "sources": ["M09"],
                "candidates": [],
                "positions": [],
                "notes": None,
            },
            call_id="c2",
        )

    llm = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", "test-key")],
    )
    agent = BrainAgent(cfg, llm, rules)
    res = agent.ask("Nomor 0812-0000-0109 itu murid siapa?")

    assert res.answer.status == "answered"
    assert res.answer.sources == ["M09"]
    # K19: phone in answer and trace must be masked
    assert "0812-0000-0109" not in res.answer.answer
    assert "0812****0109" in res.answer.answer
    assert res.trace[0].args["phone"] == "0812****0109"
    assert res.usage.calls == 2
    assert res.usage.tokens_in == 3600


def test_agent_repairs_invalid_answer_once_then_succeeds(tmp_path: Path) -> None:
    cfg = load_config()
    rules = RulesStore(cfg.data_dir / "rules.yaml", tmp_path / "rules.overlay.yaml")
    step = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal step
        step += 1
        if step == 1:
            # Invalid: conflict with empty positions
            return _tool_reply(
                "answer",
                {
                    "status": "conflict",
                    "verdict": "yes",
                    "answer": "Ada konflik.",
                    "sources": ["K08", "K09"],
                    "positions": [],
                },
                call_id="c1",
            )
        return _tool_reply(
            "answer",
            {
                "status": "conflict",
                "verdict": None,
                "answer": "K08 dan K09 bertentangan untuk budget 700 rb.",
                "sources": ["K08", "K09"],
                "positions": [
                    {"source": "K08", "says": "600-799 rb boleh dengan kuis dan video."},
                    {"source": "K09", "says": "Hanya 800 rb ke atas."},
                ],
            },
            call_id="c2",
        )

    llm = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", "test-key")],
    )
    agent = BrainAgent(cfg, llm, rules)
    res = agent.ask("Budget 700 rb boleh free trial?")

    assert res.answer.status == "conflict"
    assert len(res.answer.positions) == 2
    assert res.usage.calls == 2


def test_agent_returns_invalid_fallback_on_second_validation_failure(tmp_path: Path) -> None:
    cfg = load_config()
    rules = RulesStore(cfg.data_dir / "rules.yaml", tmp_path / "rules.overlay.yaml")

    def handler(_request: httpx.Request) -> httpx.Response:
        return _tool_reply(
            "answer",
            {"status": "ambiguous", "answer": "Ambigu", "sources": ["M03"], "candidates": []},
            call_id="c1",
        )

    llm = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", "test-key")],
    )
    agent = BrainAgent(cfg, llm, rules)
    res = agent.ask("Sisa sesi Budi Santoso?")

    assert res.answer.status == "unknown"
    assert res.answer.notes == "model output invalid"
    assert res.usage.calls == 2
