"""Groq OpenAI-compatible HTTP client with key rotation and rate-limit handling (SPEC 3.7)."""

from __future__ import annotations

import json
import logging
import re
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

import httpx

from brain.config import AppConfig, ModelProfile
from brain.privacy import redact_secrets

logger = logging.getLogger(__name__)


class LLMError(RuntimeError):
    """Base error for model client failures."""


class ToolUseFailedError(LLMError):
    """Raised when Groq rejects malformed tool calls after retries."""


class RateLimitExhaustedError(LLMError):
    """Raised when all configured API keys are rate-limited or capped."""

    def __init__(self, message: str, retry_after_s: float = 60.0) -> None:
        super().__init__(message)
        self.retry_after_s = max(1, int(round(retry_after_s)))


@dataclass
class ToolCall:
    id: str
    name: str
    arguments: dict[str, Any]
    raw_arguments: str


@dataclass
class LLMResponse:
    profile: str
    model: str
    content: str | None
    tool_calls: list[ToolCall]
    tokens_in: int
    tokens_out: int
    latency_ms: int
    finish_reason: str | None = None
    raw_message: dict[str, Any] = field(default_factory=dict)


@dataclass
class _KeyState:
    env_name: str
    secret: str
    cooldown_until: float = 0.0
    daily_exhausted: bool = False


def _parse_retry_after(headers: httpx.Headers, body_text: str) -> float:
    raw = headers.get("retry-after")
    if raw:
        try:
            return max(0.5, float(raw))
        except ValueError:
            pass
    # Groq also puts "Please try again in 4.32s" or "1m2.5s" in error messages
    m = re.search(r"try again in\s+(?:(\d+)m)?(\d+(?:\.\d+)?)s", body_text, re.IGNORECASE)
    if m:
        mins = float(m.group(1) or 0)
        secs = float(m.group(2))
        return max(0.5, mins * 60.0 + secs)
    return 10.0


def _is_daily_cap(body_text: str, retry_after: float) -> bool:
    lower = body_text.lower()
    if "per day" in lower or "tpd" in lower or "rpd" in lower or "daily" in lower:
        return True
    return retry_after > 300.0


def _recover_xml_tool_call(body_text: str) -> ToolCall | None:
    """Recover a Qwen-style <function=name><parameter=k>v</parameter> call from Groq 400."""
    try:
        payload = json.loads(body_text)
        failed_gen = str((payload.get("error") or {}).get("failed_generation") or "")
    except json.JSONDecodeError:
        return None
    if not failed_gen:
        return None
    fn_match = re.search(r"<function=([A-Za-z0-9_]+)>", failed_gen)
    if not fn_match:
        return None
    fn_name = fn_match.group(1).strip()
    args: dict[str, Any] = {}
    for p_match in re.finditer(
        r"<parameter=([A-Za-z0-9_]+)>\s*(.*?)\s*</parameter>",
        failed_gen,
        re.DOTALL,
    ):
        key = p_match.group(1).strip()
        raw_val = p_match.group(2).strip()
        if raw_val.lower() in {"null", "none", ""}:
            continue
        try:
            args[key] = json.loads(raw_val)
        except json.JSONDecodeError:
            args[key] = raw_val.strip('"')
    if not args and fn_name == "answer":
        return None
    return ToolCall(
        id="recovered_call_0",
        name=fn_name,
        arguments=args,
        raw_arguments=json.dumps(args, ensure_ascii=False),
    )


def _parse_tool_calls(message: dict[str, Any]) -> list[ToolCall]:
    parsed: list[ToolCall] = []
    for tc in message.get("tool_calls") or []:
        fn = tc.get("function") or {}
        raw_args = fn.get("arguments") or "{}"
        if isinstance(raw_args, dict):
            args = raw_args
            raw_str = json.dumps(raw_args)
        else:
            raw_str = str(raw_args)
            try:
                args = json.loads(raw_str)
                if not isinstance(args, dict):
                    args = {}
            except json.JSONDecodeError:
                args = {}
        parsed.append(
            ToolCall(
                id=str(tc.get("id", f"call_{len(parsed)}")),
                name=str(fn.get("name", "")),
                arguments=args,
                raw_arguments=raw_str,
            )
        )
    return parsed


class ModelClient:
    """Thin httpx client for OpenAI-compatible Groq chat completions."""

    def __init__(
        self,
        config: AppConfig,
        *,
        transport: httpx.BaseTransport | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
        clock_fn: Callable[[], float] = time.monotonic,
        max_wait_s: float = 20.0,
        timeout_s: float = 60.0,
        keys: list[tuple[str, str]] | None = None,
    ) -> None:
        self.config = config
        self._sleep = sleep_fn
        self._clock = clock_fn
        self.max_wait_s = max_wait_s
        key_pairs = keys if keys is not None else config.get_api_keys()
        self._keys = [_KeyState(env_name=n, secret=v) for n, v in key_pairs]
        self._key_idx = 0
        self._client = httpx.Client(
            base_url=config.provider.base_url,
            timeout=timeout_s,
            transport=transport,
        )

    def close(self) -> None:
        self._client.close()

    def _secrets(self) -> list[str]:
        return [k.secret for k in self._keys]

    def _pick_key(self, max_wait_s: float) -> _KeyState:
        if not self._keys:
            raise LLMError(
                f"No API key configured. Set {self.config.provider.api_key_env} in .env."
            )

        now = self._clock()
        n = len(self._keys)
        for offset in range(n):
            idx = (self._key_idx + offset) % n
            ks = self._keys[idx]
            if not ks.daily_exhausted and ks.cooldown_until <= now:
                self._key_idx = idx
                return ks

        non_daily = [k for k in self._keys if not k.daily_exhausted]
        if not non_daily:
            raise RateLimitExhaustedError(
                "All configured API keys hit their daily limit.",
                retry_after_s=3600.0,
            )

        soonest = min(non_daily, key=lambda k: k.cooldown_until)
        wait_s = max(0.0, soonest.cooldown_until - now)
        if wait_s > max_wait_s:
            raise RateLimitExhaustedError(
                f"All configured API keys are rate-limited; retry in {int(round(wait_s))}s.",
                retry_after_s=wait_s,
            )
        logger.info("All keys cooling down; waiting %.1fs before retry", wait_s)
        self._sleep(wait_s)
        self._key_idx = self._keys.index(soonest)
        return soonest

    def _build_payload(
        self,
        profile: ModelProfile,
        messages: list[dict[str, Any]],
        *,
        tools: list[dict[str, Any]] | None = None,
        tool_choice: str | dict[str, Any] | None = None,
        response_format: dict[str, Any] | None = None,
        temperature: float | None = None,
        max_completion_tokens: int | None = None,
        reasoning_effort: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "model": profile.model,
            "messages": messages,
            "temperature": profile.temperature if temperature is None else temperature,
            "max_completion_tokens": (
                profile.max_completion_tokens
                if max_completion_tokens is None
                else max_completion_tokens
            ),
        }
        effort = reasoning_effort if (reasoning_effort and profile.reasoning_effort) else (
            profile.reasoning_effort
        )
        if effort:
            payload["reasoning_effort"] = effort
        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = tool_choice or "auto"
        if response_format:
            payload["response_format"] = response_format
        return payload

    def chat(
        self,
        messages: list[dict[str, Any]],
        *,
        profile_id: str | None = None,
        tools: list[dict[str, Any]] | None = None,
        tool_choice: str | dict[str, Any] | None = None,
        response_format: dict[str, Any] | None = None,
        temperature: float | None = None,
        max_completion_tokens: int | None = None,
        reasoning_effort: str | None = None,
        max_wait_s: float | None = None,
    ) -> LLMResponse:
        """Execute a chat completion with automatic key rotation and retry handling."""
        profile = self.config.get_profile(profile_id)
        wait_budget = self.max_wait_s if max_wait_s is None else max_wait_s
        payload = self._build_payload(
            profile,
            messages,
            tools=tools,
            tool_choice=tool_choice,
            response_format=response_format,
            temperature=temperature,
            max_completion_tokens=max_completion_tokens,
            reasoning_effort=reasoning_effort,
        )

        tool_fail_retries = 0
        server_retries = 0
        rate_limit_retries = 0

        while rate_limit_retries < 25:
            ks = self._pick_key(wait_budget)
            start = self._clock()
            try:
                resp = self._client.post(
                    "/chat/completions",
                    headers={
                        "Authorization": f"Bearer {ks.secret}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
            except httpx.HTTPError as exc:
                safe_msg = redact_secrets(str(exc), self._secrets())
                raise LLMError(f"Network error calling model provider: {safe_msg}") from None

            latency_ms = int(round((self._clock() - start) * 1000))

            if resp.status_code == 200:
                # Proactively note very low remaining token budget for next call
                rem_tokens = resp.headers.get("x-ratelimit-remaining-tokens")
                if rem_tokens is not None:
                    try:
                        if int(rem_tokens) < 500:
                            ks.cooldown_until = max(ks.cooldown_until, self._clock() + 5.0)
                    except ValueError:
                        pass

                data = resp.json()
                choice = (data.get("choices") or [{}])[0]
                message = choice.get("message") or {}
                usage = data.get("usage") or {}
                return LLMResponse(
                    profile=profile.id,
                    model=str(data.get("model") or profile.model),
                    content=message.get("content"),
                    tool_calls=_parse_tool_calls(message),
                    tokens_in=int(usage.get("prompt_tokens") or 0),
                    tokens_out=int(usage.get("completion_tokens") or 0),
                    latency_ms=latency_ms,
                    finish_reason=choice.get("finish_reason"),
                    raw_message=message,
                )

            body_text = redact_secrets(resp.text, self._secrets())

            if resp.status_code == 429:
                rate_limit_retries += 1
                retry_after = _parse_retry_after(resp.headers, body_text)
                if _is_daily_cap(body_text, retry_after):
                    ks.daily_exhausted = True
                    logger.warning("Key %s hit daily cap; rotating.", ks.env_name)
                else:
                    ks.cooldown_until = self._clock() + retry_after
                    logger.warning(
                        "Key %s rate-limited (429); cooldown %.1fs.",
                        ks.env_name,
                        retry_after,
                    )
                self._key_idx = (self._keys.index(ks) + 1) % len(self._keys)
                continue

            if resp.status_code == 400 and "tool_use_failed" in body_text:
                if tool_fail_retries < 2:
                    tool_fail_retries += 1
                    logger.warning(
                        "Groq tool_use_failed on profile %s (retry %d/2).",
                        profile.id,
                        tool_fail_retries,
                    )
                    continue
                recovered = _recover_xml_tool_call(body_text)
                if recovered is not None:
                    logger.warning(
                        "Recovered XML tool call '%s' after tool_use_failed on %s.",
                        recovered.name,
                        profile.id,
                    )
                    return LLMResponse(
                        profile=profile.id,
                        model=profile.model,
                        content=None,
                        tool_calls=[recovered],
                        tokens_in=0,
                        tokens_out=0,
                        latency_ms=latency_ms,
                        finish_reason="tool_calls",
                    )
                raise ToolUseFailedError(
                    f"Groq tool_use_failed after retries for profile {profile.id}: "
                    f"{body_text[:200]}"
                )

            if resp.status_code in {500, 502, 503, 504} and server_retries < 3:
                server_retries += 1
                self._sleep(1.0)
                continue

            raise LLMError(
                f"Provider error {resp.status_code} for profile {profile.id}: {body_text[:400]}"
            )

        raise RateLimitExhaustedError(
            "Exceeded retry attempts across configured API keys.",
            retry_after_s=30.0,
        )
