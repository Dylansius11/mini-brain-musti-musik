"""Tests for name, phone, and teacher alias matchers (SPEC 3.3)."""

from __future__ import annotations

from pathlib import Path

from brain.matchers import find_students, match_name, match_phone
from brain.students import clean_students, load_teachers, resolve_teacher


def _load_fixture_data() -> tuple[list[dict], list]:
    root = Path(__file__).resolve().parents[1]
    teachers = load_teachers(root / "data" / "teachers.yaml")
    students = clean_students(
        root / "data" / "raw" / "students.csv",
        root / "data" / "teachers.yaml",
    )
    return students, teachers


def test_match_name_cherry_ambiguous() -> None:
    students, _ = _load_fixture_data()
    res = match_name("Cherry", students)
    assert res["ambiguous"] is True
    assert res["no_match"] is False
    assert {m["id"] for m in res["matches"]} == {"M08", "M21"}


def test_match_name_cherry_wijaya_specific() -> None:
    students, _ = _load_fixture_data()
    res = match_name("Cherry Wijaya", students)
    assert res["ambiguous"] is False
    assert [m["id"] for m in res["matches"]] == ["M21"]


def test_match_name_budi_santoso_ambiguous() -> None:
    students, _ = _load_fixture_data()
    res = match_name("Budi Santoso", students)
    assert res["ambiguous"] is True
    assert res["no_match"] is False
    assert {m["id"] for m in res["matches"]} == {"M03", "M17"}


def test_match_name_dimas_prakoso_no_match_near_m05() -> None:
    students, _ = _load_fixture_data()
    res = match_name("Dimas Prakoso", students)
    assert res["no_match"] is True
    assert res["ambiguous"] is False
    assert res["matches"] == []
    assert [n["id"] for n in res["near"]] == ["M05"]


def test_match_name_joshua_lim_exact() -> None:
    students, _ = _load_fixture_data()
    res = match_name("Joshua Lim", students)
    assert res["ambiguous"] is False
    assert res["no_match"] is False
    assert [m["id"] for m in res["matches"]] == ["M12"]


def test_match_phone_across_formats() -> None:
    students, _ = _load_fixture_data()
    for raw_phone in ["0812-0000-0109", "62-812-0000-0109", "+62 812 0000 0109", "081200000109"]:
        found = match_phone(raw_phone, students)
        assert [s["id"] for s in found] == ["M09"]


def test_resolve_all_five_rina_spellings() -> None:
    students, teachers = _load_fixture_data()
    spellings = ["Rina", "Kak Rina", "rina s", "Rina S.", "kak rina"]
    for spelling in spellings:
        resolved = resolve_teacher(spelling, teachers)
        assert resolved is not None
        assert resolved.id == "T-RINA"
        active = find_students(students, teachers, teacher=spelling, status="active")
        assert active["count"] == 6
        assert [s["id"] for s in active["students"]] == ["M01", "M04", "M09", "M12", "M19", "M21"]


def test_find_students_active_zero_sessions() -> None:
    students, teachers = _load_fixture_data()
    res = find_students(students, teachers, status="active", sessions_left=0, sessions_op="eq")
    assert res["count"] == 4
    assert [s["id"] for s in res["students"]] == ["M04", "M10", "M14", "M19"]
