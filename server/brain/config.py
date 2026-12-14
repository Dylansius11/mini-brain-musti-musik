"""Configuration and repository path helpers (SPEC section 9)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv

DEFAULT_TODAY = "2026-12-14"
DEFAULT_CORS_ORIGINS = ("http://localhost:5173", "http://127.0.0.1:5173")


def repo_root() -> Path:
    """Resolve the project root once from BRAIN_ROOT env or package location, never cwd."""
    env_root = os.getenv("BRAIN_ROOT", "").strip()
    if env_root:
        return Path(env_root).resolve()
    here = Path(__file__).resolve()
    for parent in here.parents:
        if (parent / "models.yaml").is_file() and (parent / "data").is_dir():
            return parent
    return here.parents[2]


def _load_local_dotenv(root: Path) -> None:
    """Load .env only as a local fallback when present; env vars always take precedence."""
    env_file = root / ".env"
    if env_file.is_file():
        load_dotenv(env_file, override=False)


def _parse_cors_origins() -> tuple[str, ...]:
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if not raw:
        return DEFAULT_CORS_ORIGINS
    origins = tuple(item.strip() for item in raw.split(",") if item.strip())
    return origins or DEFAULT_CORS_ORIGINS


def _parse_rate_limit_per_min() -> int | None:
    raw = os.getenv("RATE_LIMIT_PER_MIN", "").strip()
    if not raw:
        return None
    try:
        val = int(raw)
        return val if val > 0 else None
    except ValueError:
        return None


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
    state_backend: str = "file"
    cors_origins: tuple[str, ...] = field(default_factory=lambda: DEFAULT_CORS_ORIGINS)
    rate_limit_per_min: int | None = None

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

    def get_api_keys(self, prefer: str = "primary") -> list[tuple[str, str]]:
        """Return configured (env_name, secret_value) pairs from env first, .env as fallback."""
        _load_local_dotenv(self.root)
        keys: list[tuple[str, str]] = []
        primary = os.getenv(self.provider.api_key_env, "").strip()
        if primary:
            keys.append((self.provider.api_key_env, primary))
        if self.provider.fallback_key_env:
            fallback = os.getenv(self.provider.fallback_key_env, "").strip()
            if fallback and fallback != primary:
                keys.append((self.provider.fallback_key_env, fallback))
        if prefer.strip().lower() == "fallback" and len(keys) >= 2:
            return [keys[1], keys[0]]
        return keys


def load_config(root: Path | None = None) -> AppConfig:
    """Load provider and model profiles from models.yaml plus env-first runtime settings."""
    base = (root or repo_root()).resolve()
    _load_local_dotenv(base)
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
        state_backend=os.getenv("STATE_BACKEND", "file").strip() or "file",
        cors_origins=_parse_cors_origins(),
        rate_limit_per_min=_parse_rate_limit_per_min(),
    )
