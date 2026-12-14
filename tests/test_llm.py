"""Unit tests for ModelClient with a fake httpx transport (no network)."""

from __future__ import annotations

import json
from typing import Any

import httpx
import pytest

from brain.config import load_config
from brain.llm import LLMError, ModelClient, RateLimitExhaustedError


def _ok_body(
    model: str,
    *,
    content: str | None = "ok",
    tool_calls: list[dict[str, Any]] | None = None,
    prompt_tokens: int = 1200,
    completion_tokens: int = 150,
) -> dict[str, Any]:
    msg: dict[str, Any] = {"role": "assistant", "content": content}
    if tool_calls:
        msg["tool_calls"] = tool_calls
    return {
        "model": model,
        "choices": [{"message": msg, "finish_reason": "tool_calls" if tool_calls else "stop"}],
        "usage": {
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
        },
    }


def test_profile_payload_and_usage_accounting() -> None:
    cfg = load_config()
    seen_payloads: list[dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        seen_payloads.append(body)
        return httpx.Response(
            200,
            json=_ok_body(
                body["model"],
                content=None,
                tool_calls=[
                    {
                        "id": "call_1",
                        "type": "function",
                        "function": {
                            "name": "answer",
                            "arguments": json.dumps({"status": "answered", "answer": "20 menit"}),
                        },
                    }
                ],
                prompt_tokens=1500,
                completion_tokens=90,
            ),
        )

    client = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", "test-primary-key")],
    )
    res_strong = client.chat([{"role": "user", "content": "hi"}], profile_id="strong")
    res_alt = client.chat([{"role": "user", "content": "hi"}], profile_id="alt")

    assert seen_payloads[0]["model"] == "openai/gpt-oss-120b"
    assert seen_payloads[0]["reasoning_effort"] == "low"
    assert seen_payloads[1]["model"] == "qwen/qwen3.8-27b"
    assert "reasoning_effort" not in seen_payloads[1]

    assert res_strong.tokens_in == 1500
    assert res_strong.tokens_out == 90
    assert res_strong.tool_calls[0].name == "answer"
    assert res_strong.tool_calls[0].arguments["answer"] == "20 menit"
    assert res_alt.profile == "alt"


def test_key_fallback_on_429() -> None:
    cfg = load_config()
    seen_auth: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        auth = request.headers["authorization"]
        seen_auth.append(auth)
        if "primary" in auth:
            return httpx.Response(
                429,
                headers={"retry-after": "15"},
                json={"error": {"message": "Rate limit reached on tokens per minute"}},
            )
        return httpx.Response(200, json=_ok_body("openai/gpt-oss-120b", content="from fallback"))

    client = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[
            ("GROQ_API_KEY", "test-primary-secret"),
            ("GROQ_API_KEY_FALLBACK", "test-fallback-secret"),
        ],
    )
    res = client.chat([{"role": "user", "content": "hello"}], profile_id="strong")
    assert res.content == "from fallback"
    assert len(seen_auth) == 2
    assert "primary" in seen_auth[0]
    assert "fallback" in seen_auth[1]


def test_both_keys_exhausted_raises_rate_limit_error() -> None:
    cfg = load_config()

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            429,
            headers={"retry-after": "60"},
            json={"error": {"message": "Rate limit reached on tokens per day (TPD)"}},
        )

    client = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[
            ("GROQ_API_KEY", "test-key-one"),
            ("GROQ_API_KEY_FALLBACK", "test-key-two"),
        ],
        max_wait_s=5.0,
    )
    with pytest.raises(RateLimitExhaustedError) as exc_info:
        client.chat([{"role": "user", "content": "hello"}])
    assert exc_info.value.retry_after_s >= 1
    assert "test-key-one" not in str(exc_info.value)
    assert "test-key-two" not in str(exc_info.value)


def test_tool_use_failed_retries_and_redacts_secrets() -> None:
    cfg = load_config()
    calls = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(
                400,
                json={"error": {"code": "tool_use_failed", "message": "Failed to call tool"}},
            )
        return httpx.Response(200, json=_ok_body("openai/gpt-oss-120b", content="recovered"))

    fake_secret = "gsk" + "_secret_should_never_leak"
    client = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", fake_secret)],
    )
    res = client.chat([{"role": "user", "content": "hello"}])
    assert calls == 2
    assert res.content == "recovered"

    # Also verify non-retryable errors never leak secrets
    def failing_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, text=f"Invalid key {fake_secret}")

    failing_client = ModelClient(
        cfg,
        transport=httpx.MockTransport(failing_handler),
        keys=[("GROQ_API_KEY", fake_secret)],
    )
    with pytest.raises(LLMError) as exc_info:
        failing_client.chat([{"role": "user", "content": "hello"}])
    assert fake_secret not in str(exc_info.value)


def test_tool_use_failed_recovers_qwen_xml_fallback() -> None:
    cfg = load_config()
    xml_gen = (
        "<tool_call>\n<function=answer>\n"
        "<parameter=status>\nanswered\n</parameter>\n"
        "<parameter=verdict>\n\"yes\"\n</parameter>\n"
        "<parameter=answer>\nSudah bayar.\n</parameter>\n"
        "<parameter=sources>\n[\"P04\", \"M12\"]\n</parameter>\n"
        "</function>\n</tool_call>"
    )

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            400,
            json={
                "error": {
                    "code": "tool_use_failed",
                    "message": "Failed to call a function.",
                    "failed_generation": xml_gen,
                }
            },
        )

    client = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", "test-key")],
    )
    res = client.chat([{"role": "user", "content": "hi"}], profile_id="alt")
    assert len(res.tool_calls) == 1
    assert res.tool_calls[0].name == "answer"
    assert res.tool_calls[0].arguments["verdict"] == "yes"
    assert res.tool_calls[0].arguments["sources"] == ["P04", "M12"]
