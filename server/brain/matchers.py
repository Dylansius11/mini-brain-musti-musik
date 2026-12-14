"""Student name, phone, and teacher matchers (SPEC 3.3)."""

from __future__ import annotations

from typing import Any

from rapidfuzz import fuzz

from brain.privacy import mask_phone, normalize_phone
from brain.students import (
    STATUS_MAP,
    Teacher,
    normalize_person_name,
    normalize_teacher_key,
    resolve_teacher,
)

MATCH_THRESHOLD = 0.85
NEAR_THRESHOLD = 0.60


def _compact_student(student: dict[str, Any]) -> dict[str, Any]:
    """Return a compact, K19-safe student summary (no unmasked phone)."""
    return {
        "id": student["id"],
        "name": student["name"],
        "phone_masked": student["phone_masked"],
        "teacher": student["teacher"],
        "status": student["status"],
        "sessions_left": student["sessions_left"],
        "join": student["join"],
    }


def match_name(query: str, students: list[dict[str, Any]]) -> dict[str, Any]:
    """Score every student against query and split into matches (>=0.85) and near (0.60..0.85)."""
    q_norm = normalize_person_name(query)
    q_tokens = q_norm.split()

    scored: list[dict[str, Any]] = []
    if q_norm:
        for student in students:
            s_norm = normalize_person_name(student["name"])
            s_tokens = s_norm.split()
            if q_norm == s_norm:
                score = 1.0
                reason = "exact"
            elif q_tokens and all(tok in s_tokens for tok in q_tokens):
                score = 0.9
                reason = "token_match"
            else:
                raw_ratio = fuzz.token_sort_ratio(q_norm, s_norm) / 100.0
                score = round(min(raw_ratio, 0.84), 2)
                reason = "fuzzy"

            if score >= NEAR_THRESHOLD:
                entry = _compact_student(student)
                entry["score"] = score
                entry["reason"] = reason
                scored.append(entry)

    scored.sort(key=lambda item: (-item["score"], item["id"]))
    matches = [c for c in scored if c["score"] >= MATCH_THRESHOLD]
    near = [c for c in scored if NEAR_THRESHOLD <= c["score"] < MATCH_THRESHOLD]

    return {
        "query": query,
        "normalized": q_norm,
        "matches": matches,
        "near": near,
        "ambiguous": len(matches) >= 2,
        "no_match": len(matches) == 0,
    }


def match_phone(query: str, students: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Find students matching a phone number in any formatting."""
    target = normalize_phone(query)
    if not target:
        return []
    return [s for s in students if s["phone"] == target]


def _looks_like_phone(query: str) -> bool:
    """Return True when query is predominantly a phone number (digits and phone punctuation)."""
    stripped = query.strip()
    if not stripped:
        return False
    digits = [ch for ch in stripped if ch.isdigit()]
    if len(digits) < 6:
        return False
    allowed = set("0123456789+- ()")
    return all(ch in allowed for ch in stripped)


def match_query(
    query: str,
    students: list[dict[str, Any]],
    teachers: list[Teacher],
) -> dict[str, Any]:
    """Detect phone, teacher alias, or student name for POST /api/data/match-name (SPEC 5)."""
    if _looks_like_phone(query):
        masked = mask_phone(query)
        matched = [_compact_student(s) for s in match_phone(query, students)]
        return {
            "kind": "phone",
            "query": masked,
            "masked": masked,
            "students": matched,
        }

    teacher = resolve_teacher(query, teachers)
    if teacher is not None:
        matched = [_compact_student(s) for s in students if s["teacher_id"] == teacher.id]
        return {
            "kind": "teacher",
            "query": query.strip(),
            "teacher": {
                "id": teacher.id,
                "name": teacher.name,
                "display": teacher.display,
            },
            "students": matched,
        }

    res = match_name(query, students)
    return {"kind": "name", **res}


def find_students(
    students: list[dict[str, Any]],
    teachers: list[Teacher],
    *,
    name: str | None = None,
    phone: str | None = None,
    teacher: str | None = None,
    status: str | None = None,
    sessions_left: int | None = None,
    sessions_op: str = "eq",
) -> dict[str, Any]:
    """Filter and look up students for the agent tool and tests (SPEC 3.6)."""
    pool = list(students)
    teacher_note: str | None = None

    if teacher:
        resolved = resolve_teacher(teacher, teachers)
        if resolved:
            pool = [s for s in pool if s["teacher_id"] == resolved.id]
            teacher_note = f"{resolved.display} ({resolved.name})"
        else:
            key = normalize_teacher_key(teacher)
            pool = [s for s in pool if normalize_teacher_key(s["teacher"]) == key]
            teacher_note = f"unknown teacher '{teacher}'"

    if status:
        norm_status = STATUS_MAP.get(status.strip().lower(), status.strip().lower())
        pool = [s for s in pool if s["status"] == norm_status]

    if sessions_left is not None:
        op = (sessions_op or "eq").lower()
        if op == "eq":
            pool = [s for s in pool if s["sessions_left"] == sessions_left]
        elif op == "lt":
            pool = [s for s in pool if s["sessions_left"] < sessions_left]
        elif op == "gt":
            pool = [s for s in pool if s["sessions_left"] > sessions_left]
        elif op == "lte":
            pool = [s for s in pool if s["sessions_left"] <= sessions_left]
        elif op == "gte":
            pool = [s for s in pool if s["sessions_left"] >= sessions_left]

    if phone:
        pool = match_phone(phone, pool)

    name_match: dict[str, Any] | None = None
    if name:
        name_match = match_name(name, pool)
        matched_ids = {m["id"] for m in name_match["matches"]}
        pool = [s for s in pool if s["id"] in matched_ids]

    compact = [_compact_student(s) for s in pool]
    result: dict[str, Any] = {
        "count": len(compact),
        "students": compact,
    }
    if teacher_note:
        result["teacher_resolved"] = teacher_note
    if name_match is not None:
        result["name_match"] = {
            "matches": name_match["matches"],
            "near": name_match["near"],
            "ambiguous": name_match["ambiguous"],
            "no_match": name_match["no_match"],
        }
    return result
