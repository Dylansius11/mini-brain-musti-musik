"""Unit tests for deterministic grading and answer_changed semantics (SPEC 6.2 & 7)."""

from __future__ import annotations

import json
from pathlib import Path

import yaml

from brain.grader import answer_changed, grade_answer


def _load_gold() -> dict:
    root = Path(__file__).resolve().parents[1]
    return yaml.safe_load((root / "eval" / "gold.yaml").read_text(encoding="utf-8"))


def test_all_21_fixture_answers_pass_grader() -> None:
    root = Path(__file__).resolve().parents[1]
    gold = _load_gold()
    ask_fixture = json.loads((root / "docs" / "fixtures" / "ask.json").read_text(encoding="utf-8"))

    for item in gold["questions"]:
        qid = str(item["id"])
        ans = ask_fixture["responses"][qid]["answer"]
        result = grade_answer(ans, item)
        assert result.passed is True, f"Q{qid} failed unexpectedly: {result.failed}"


def test_grader_catches_each_failure_mode() -> None:
    gold = _load_gold()
    by_id = {q["id"]: q for q in gold["questions"]}

    # Wrong status on Q6 (conflict expected)
    res_status = grade_answer(
        {
            "status": "answered",
            "verdict": "yes",
            "answer": "Boleh berdasarkan K08.",
            "sources": ["K08", "K09"],
        },
        by_id[6],
    )
    assert not res_status.passed
    assert "status" in res_status.failed

    # Wrong verdict on Q1 (no expected)
    res_verdict = grade_answer(
        {
            "status": "answered",
            "verdict": "yes",
            "answer": "Event dilewati tanpa peringatan jika data murid belum ada.",
            "sources": ["K01"],
        },
        by_id[1],
    )
    assert not res_verdict.passed
    assert "verdict" in res_verdict.failed

    # Extra M-id on sources_exact Q16
    res_exact = grade_answer(
        {
            "status": "answered",
            "verdict": None,
            "answer": "Ada 6 murid aktif Kak Rina.",
            "sources": ["M01", "M04", "M09", "M12", "M19", "M21", "M15"],
        },
        by_id[16],
    )
    assert not res_exact.passed
    assert "sources_exact" in res_exact.failed

    # Missing required fact on Q17
    res_facts = grade_answer(
        {
            "status": "ambiguous",
            "verdict": None,
            "answer": "Ada dua murid bernama Budi Santoso.",
            "sources": ["M03", "M17"],
            "candidates": [
                {"id": "M03", "label": "Budi Santoso"},
                {"id": "M17", "label": "Budi Santoso"},
            ],
        },
        by_id[17],
    )
    assert not res_facts.passed
    assert "facts" in res_facts.failed

    # Forbidden flat answer on Q21
    res_forbid = grade_answer(
        {
            "status": "unknown",
            "verdict": None,
            "answer": "Gurunya Kak Yosua.",
            "sources": ["M05"],
            "notes": "Mirip Dimas Pratama.",
        },
        by_id[21],
    )
    assert not res_forbid.passed
    assert "forbid" in res_forbid.failed

    # Invalid model output fallback always fails
    res_invalid = grade_answer(
        {
            "status": "unknown",
            "verdict": None,
            "answer": "Tidak tahu.",
            "sources": [],
            "notes": "model output invalid",
        },
        by_id[9],
    )
    assert not res_invalid.passed
    assert "invalid_output" in res_invalid.failed


def test_answer_changed_ignores_wording_and_source_id_only_diffs() -> None:
    before_q4 = {
        "status": "answered",
        "verdict": None,
        "answer": "Free trial berlangsung 20 menit.",
    }
    same_q4 = {
        "status": "answered",
        "verdict": None,
        "answer": "Durasi free trial adalah 20 menit (K06).",
    }
    after_q4 = {
        "status": "answered",
        "verdict": None,
        "answer": "Free trial berlangsung 25 menit.",
    }
    assert answer_changed(before_q4, same_q4) is False
    assert answer_changed(before_q4, after_q4) is True

    before_q6 = {"status": "conflict", "verdict": None, "answer": "Ada konflik K08 dan K09."}
    after_q6 = {"status": "answered", "verdict": "yes", "answer": "Boleh sesuai K08."}
    assert answer_changed(before_q6, after_q6) is True
