"""Offline tests for the resumable eval runner, cost calculation, and table formatter."""

from __future__ import annotations

import json
from pathlib import Path

import httpx

from brain.config import load_config
from brain.evalkit import compute_cost_per_1000, format_results_table, run_eval
from brain.llm import ModelClient


def test_cost_calculation_and_table_formatting() -> None:
    cfg = load_config()
    strong = cfg.get_profile("strong")
    usd, idr = compute_cost_per_1000(2500, 200, strong, cfg.usd_idr)
    # (2500 * 0.33 + 200 * 0.71) / 1e6 * 1000 = 0.967 USD
    assert usd == 0.967
    assert idr == round(0.967 * 16500)

    root = Path(__file__).resolve().parents[1]
    fixture = json.loads(
        (root / "docs" / "fixtures" / "eval.results.json").read_text(encoding="utf-8")
    )
    table = format_results_table(fixture)
    assert "GPT-OSS 120B" not in table or "`strong`" in table
    assert "`strong`" in table
    assert "`alt`" in table
    assert "Groq free tier" in table


def test_run_eval_resumes_from_jsonl_cache(tmp_path: Path) -> None:
    cfg = load_config()
    # Point eval_dir to tmp_path with a copy of gold.yaml so real eval/ stays untouched
    (tmp_path / "eval").mkdir()
    (tmp_path / "eval" / "gold.yaml").write_text(
        (cfg.eval_dir / "gold.yaml").read_text(encoding="utf-8"),
        encoding="utf-8",
    )

    calls = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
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
                "usage": {"prompt_tokens": 2000, "completion_tokens": 100},
            },
        )

    # Create a custom AppConfig pointing eval_dir to tmp_path/eval while reading real data/
    class _TempConfig(type(cfg)):  # type: ignore[misc]
        @property
        def eval_dir(self) -> Path:
            return tmp_path / "eval"

    tmp_cfg = _TempConfig(
        root=cfg.root,
        provider=cfg.provider,
        default_profile=cfg.default_profile,
        profiles=cfg.profiles,
        eval_profiles=cfg.eval_profiles,
        eval_runs=cfg.eval_runs,
        usd_idr=cfg.usd_idr,
        today=cfg.today,
    )

    llm = ModelClient(
        tmp_cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", "test-key")],
    )
    res1 = run_eval(tmp_cfg, llm, profiles=["strong"], runs=1, only_ids={4})
    assert calls == 1
    assert res1["models"][0]["runs"][0]["correct"] == 1

    # Second run must hit the JSONL cache and make 0 new API calls
    res2 = run_eval(tmp_cfg, llm, profiles=["strong"], runs=1, only_ids={4})
    assert calls == 1
    assert res2["models"][0]["runs"][0]["correct"] == 1
