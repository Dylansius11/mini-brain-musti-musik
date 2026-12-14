"""Contract tests for the versioned rules store (SPEC 3.5)."""

from __future__ import annotations

import json
from pathlib import Path

from brain.rules import RulesStore


def test_rules_store_matches_fixture(tmp_path: Path) -> None:
    root = Path(__file__).resolve().parents[1]
    expected = json.loads((root / "docs" / "fixtures" / "rules.json").read_text(encoding="utf-8"))
    store = RulesStore(root / "data" / "rules.yaml", tmp_path / "rules.overlay.yaml")
    actual = {"as_of": "2026-12-14", "rules": store.get_rules("2026-12-14")}
    assert actual == expected


def test_rules_store_as_of_overlay_and_upcoming(tmp_path: Path) -> None:
    root = Path(__file__).resolve().parents[1]
    overlay = tmp_path / "rules.overlay.yaml"
    store = RulesStore(root / "data" / "rules.yaml", overlay)

    # Put K09 on_hold effective 2026-12-12
    store.append_version("K09", effective_from="2026-12-12", status="on_hold")
    # Amend K06 effective 2026-12-15
    store.append_version(
        "K06",
        effective_from="2026-12-15",
        status="active",
        text=(
            "Free trial berlangsung 25 menit. Jangan tawarkan diskon atau paket di luar "
            "daftar harga. One on one 5 menit dengan admin sebelum trial tidak dipakai lagi."
        ),
    )

    # As of 2026-12-10: K09 is still active
    k09_dec10 = store.get_rule("K09", "2026-12-10")
    assert k09_dec10 is not None
    assert k09_dec10["status"] == "active"

    # As of 2026-12-14: K09 is on_hold, K06 is still 20 menit with upcoming change noted
    k09_dec14 = store.get_rule("K09", "2026-12-14")
    assert k09_dec14 is not None
    assert k09_dec14["status"] == "on_hold"
    assert "on_hold" in k09_dec14["annotation"]

    k06_dec14 = store.get_rule("K06", "2026-12-14")
    assert k06_dec14 is not None
    assert "20 menit" in k06_dec14["text"]
    assert "2026-12-15" in k06_dec14["annotation"]

    prompt_dec14 = store.format_for_prompt("2026-12-14")
    assert "TIDAK BERLAKU: digantikan oleh K06" in prompt_dec14
    assert "TIDAK BERLAKU: on_hold sejak 2026-12-12" in prompt_dec14
    assert "PERUBAHAN MENDATANG mulai 2026-12-15" in prompt_dec14

    # As of 2026-12-15: K06 switches to 25 menit
    k06_dec15 = store.get_rule("K06", "2026-12-15")
    assert k06_dec15 is not None
    assert "25 menit" in k06_dec15["text"]
    assert "annotation" not in k06_dec15

    # Reset removes overlay and restores seed
    store.reset_overlay()
    assert not overlay.exists()
    k06_reset = store.get_rule("K06", "2026-12-15")
    assert k06_reset is not None
    assert "20 menit" in k06_reset["text"]
