"""FastAPI application for Company Brain Mini."""

from __future__ import annotations

import csv
from pathlib import Path
from typing import Any

import yaml
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from brain.config import AppConfig, load_config


def _count_csv_rows(path: Path) -> int:
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return sum(1 for _ in csv.DictReader(f))


def _count_rules(path: Path) -> int:
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    return len(raw.get("rules", []))


def create_app(config: AppConfig | None = None) -> FastAPI:
    cfg = config or load_config()
    app = FastAPI(title="Musti Musik Company Brain Mini", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    def get_health() -> dict[str, Any]:
        default_prof = cfg.get_profile()
        return {
            "ok": True,
            "model": {"profile": default_prof.id, "label": default_prof.label},
            "rules": _count_rules(cfg.data_dir / "rules.yaml"),
            "students": _count_csv_rows(cfg.raw_dir / "students.csv"),
            "payments": _count_csv_rows(cfg.raw_dir / "payments.csv"),
        }

    return app


app = create_app()
