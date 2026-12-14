"""Configuration and repository path helpers."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv

DEFAULT_TODAY = "2026-12-14"


def repo_root() -> Path:
    """Return the repository root directory."""
    # server/brain/config.py -> repo root is 2 levels above server/
    return Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class PricePerMillion:
    input: float
    output: float


@dataclass(frozen=True)
class ModelProfile:
    id: str
    label: str
    model: str
    temperature: float
    max_completion_tokens: int
    price_usd_per_m: PricePerMillion
    reasoning_effort: str | None = None


@dataclass(frozen=True)
class ProviderConfig:
    base_url: str
    api_key_env: str
    fallback_key_env: str | None


@dataclass(frozen=True)
class AppConfig:
    root: Path
    provider: ProviderConfig
    default_profile: str
    profiles: dict[str, ModelProfile]
    eval_profiles: list[str]
    eval_runs: int
    usd_idr: float
    today: str = DEFAULT_TODAY

    @property
    def data_dir(self) -> Path:
        return self.root / "data"

    @property
    def raw_dir(self) -> Path:
        return self.data_dir / "raw"

    @property
    def state_dir(self) -> Path:
        return self.data_dir / "state"

    @property
    def eval_dir(self) -> Path:
        return self.root / "eval"

    @property
    def web_dist_dir(self) -> Path:
        return self.root / "web" / "dist"

    def get_profile(self, profile_id: str | None = None) -> ModelProfile:
        key = profile_id or self.default_profile
        if key not in self.profiles:
            raise KeyError(f"Unknown model profile: {key}")
        return self.profiles[key]

    def get_api_keys(self) -> list[tuple[str, str]]:
        """Return configured (env_name, secret_value) pairs without logging them."""
        load_dotenv(self.root / ".env", override=False)
        keys: list[tuple[str, str]] = []
        primary = os.getenv(self.provider.api_key_env, "").strip()
        if primary:
            keys.append((self.provider.api_key_env, primary))
        if self.provider.fallback_key_env:
            fallback = os.getenv(self.provider.fallback_key_env, "").strip()
            if fallback and fallback != primary:
                keys.append((self.provider.fallback_key_env, fallback))
        return keys


def load_config(root: Path | None = None) -> AppConfig:
    """Load provider and model profiles from models.yaml."""
    base = (root or repo_root()).resolve()
    raw: dict[str, Any] = yaml.safe_load((base / "models.yaml").read_text(encoding="utf-8"))

    prov_raw = raw["provider"]
    provider = ProviderConfig(
        base_url=str(prov_raw["base_url"]).rstrip("/"),
        api_key_env=str(prov_raw["api_key_env"]),
        fallback_key_env=prov_raw.get("fallback_key_env"),
    )

    profiles: dict[str, ModelProfile] = {}
    for pid, pdata in raw["profiles"].items():
        price = pdata["price_usd_per_m"]
        profiles[pid] = ModelProfile(
            id=pid,
            label=str(pdata["label"]),
            model=str(pdata["model"]),
            temperature=float(pdata.get("temperature", 0.2)),
            max_completion_tokens=int(pdata.get("max_completion_tokens", 1500)),
            price_usd_per_m=PricePerMillion(
                input=float(price["input"]),
                output=float(price["output"]),
            ),
            reasoning_effort=pdata.get("reasoning_effort"),
        )

    return AppConfig(
        root=base,
        provider=provider,
        default_profile=str(raw["default"]),
        profiles=profiles,
        eval_profiles=[str(p) for p in raw.get("eval_profiles", list(profiles.keys()))],
        eval_runs=int(raw.get("eval_runs", 3)),
        usd_idr=float(raw.get("usd_idr", 16500)),
        today=DEFAULT_TODAY,
    )
