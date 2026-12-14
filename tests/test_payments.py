"""Contract tests for payment cleaning and candidate matching (SPEC 3.4)."""

from __future__ import annotations

import json
from pathlib import Path

from brain.payments import clean_payments, find_payments
from brain.students import clean_students


def test_clean_payments_classes_and_candidates_match_fixture() -> None:
    root = Path(__file__).resolve().parents[1]
    expected = json.loads(
        (root / "docs" / "fixtures" / "payments.clean.json").read_text(encoding="utf-8")
    )
    students = clean_students(
        root / "data" / "raw" / "students.csv",
        root / "data" / "teachers.yaml",
    )
    actual = clean_payments(root / "data" / "raw" / "payments.csv", students)

    assert len(actual) == len(expected["rows"])
    for got, want in zip(actual, expected["rows"], strict=True):
        assert got["id"] == want["id"]
        assert got["date"] == want["date"]
        assert got["payer"] == want["payer"]
        assert got["amount"] == want["amount"]
        assert got["note"] == want["note"]
        assert got["raw"] == want["raw"]
        assert got["match"] == want["match"]
        assert {c["student_id"] for c in got["candidates"]} == {
            c["student_id"] for c in want["candidates"]
        }
        assert [c["student_id"] for c in got["candidates"]] == [
            c["student_id"] for c in want["candidates"]
        ]


def test_find_payments_filters() -> None:
    root = Path(__file__).resolve().parents[1]
    students = clean_students(
        root / "data" / "raw" / "students.csv",
        root / "data" / "teachers.yaml",
    )
    payments = clean_payments(root / "data" / "raw" / "payments.csv", students)

    cherry = find_payments(payments, students, student_name="Cherry", month="2026-12")
    assert [p["id"] for p in cherry["payments"]] == ["P01"]
    assert cherry["payments"][0]["match"] == "ambiguous"

    by_id = find_payments(payments, students, student_id="M12")
    assert [p["id"] for p in by_id["payments"]] == ["P04"]

    by_payer = find_payments(payments, students, payer="oscar")
    assert [p["id"] for p in by_payer["payments"]] == ["P02"]
