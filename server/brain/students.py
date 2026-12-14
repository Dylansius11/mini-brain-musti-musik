"""Student CSV cleaner and teacher alias loader (SPEC 3.2)."""

from __future__ import annotations

import csv
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from brain.privacy import mask_phone, mask_raw_phone, normalize_phone

STATUS_MAP = {
    "aktif": "active",
    "cuti": "paused",
    "berhenti": "stopped",
    "stop": "stopped",
}

_ISO_DATE_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
_DMY_DATE_RE = re.compile(r"^(\d{2})[-/](\d{2})[-/](\d{4})$")


@dataclass(frozen=True)
class Teacher:
    id: str
    name: str
    display: str
    aliases: tuple[str, ...]


def normalize_teacher_key(raw: str) -> str:
    """Lowercase, strip honorific 'kak' and dots, collapse whitespace."""
    text = raw.lower().replace(".", " ")
    tokens = [tok for tok in text.split() if tok != "kak"]
    return " ".join(tokens)


def normalize_person_name(raw: str) -> str:
    """Lowercase, trim, drop common honorifics, collapse whitespace."""
    text = raw.strip().lower().replace(".", " ")
    honorifics = {"kak", "pak", "bu", "ibu", "bapak", "mr", "mrs", "ms"}
    tokens = [tok for tok in text.split() if tok not in honorifics]
    return " ".join(tokens)


def load_teachers(path: Path) -> list[Teacher]:
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    teachers: list[Teacher] = []
    for item in raw.get("teachers", []):
        aliases = tuple(
            dict.fromkeys(
                normalize_teacher_key(a)
                for a in [item["name"], item["display"], *item.get("aliases", [])]
            )
        )
        teachers.append(
            Teacher(
                id=str(item["id"]),
                name=str(item["name"]),
                display=str(item["display"]),
                aliases=aliases,
            )
        )
    return teachers


def resolve_teacher(raw: str, teachers: list[Teacher]) -> Teacher | None:
    """Resolve any teacher alias spelling to its canonical Teacher record."""
    key = normalize_teacher_key(raw)
    if not key:
        return None
    for teacher in teachers:
        if key in teacher.aliases:
            return teacher
    return None


def _parse_join_date(raw: str) -> tuple[str, bool]:
    """Parse join date to ISO YYYY-MM-DD and return (iso_date, is_ambiguous_dmy)."""
    value = raw.strip()
    if _ISO_DATE_RE.match(value):
        return value, False
    match = _DMY_DATE_RE.match(value)
    if match:
        day, month, year = int(match.group(1)), int(match.group(2)), int(match.group(3))
        ambiguous = day <= 12 and month <= 12
        return f"{year:04d}-{month:02d}-{day:02d}", ambiguous
    return value, False


def clean_students(csv_path: Path, teachers_path: Path) -> list[dict[str, Any]]:
    """Load and clean students.csv into the internal record shape (SPEC 3.2)."""
    teachers = load_teachers(teachers_path)
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        raw_rows = list(csv.DictReader(f))

    norm_names = [normalize_person_name(r["Nama"]) for r in raw_rows]
    name_counts = Counter(norm_names)

    cleaned: list[dict[str, Any]] = []
    for row, norm_name in zip(raw_rows, norm_names, strict=True):
        raw_name = row["Nama"].strip()
        raw_phone = row["No WA"].strip()
        raw_teacher = row["Guru"].strip()
        raw_status = row["Status"].strip()
        raw_join = row["Join"].strip()

        phone = normalize_phone(raw_phone)
        phone_masked = mask_phone(phone)

        teacher = resolve_teacher(raw_teacher, teachers)
        teacher_id = teacher.id if teacher else None
        teacher_display = teacher.display if teacher else raw_teacher

        status = STATUS_MAP.get(raw_status.lower(), raw_status.lower())
        join_iso, date_ambiguous = _parse_join_date(raw_join)

        flags: list[str] = []
        if len(norm_name.split()) < 2:
            flags.append("single_word_name")
        if name_counts[norm_name] >= 2:
            flags.append("duplicate_name")
        if len(phone) != 12:
            flags.append("phone_length_unusual")
        if date_ambiguous:
            flags.append("date_ambiguous_dmy")
        if teacher is None:
            flags.append("teacher_unknown")

        cleaned.append(
            {
                "id": row["ID"].strip(),
                "name": raw_name,
                "phone": phone,
                "phone_masked": phone_masked,
                "teacher_id": teacher_id,
                "teacher": teacher_display,
                "status": status,
                "sessions_left": int(row["Sisa sesi"].strip()),
                "join": join_iso,
                "raw": {
                    "name": raw_name,
                    "phone": raw_phone,
                    "teacher": raw_teacher,
                    "status": raw_status,
                    "join": raw_join,
                },
                "flags": flags,
            }
        )

    return cleaned


def mask_student_for_api(student: dict[str, Any]) -> dict[str, Any]:
    """Return a K19-safe public view of a student record (no full phone anywhere)."""
    raw = dict(student["raw"])
    raw["phone"] = mask_raw_phone(raw["phone"])
    return {
        "id": student["id"],
        "name": student["name"],
        "phone_masked": student["phone_masked"],
        "teacher_id": student["teacher_id"],
        "teacher": student["teacher"],
        "status": student["status"],
        "sessions_left": student["sessions_left"],
        "join": student["join"],
        "raw": raw,
        "flags": list(student["flags"]),
    }


def summarize_flags(students: list[dict[str, Any]]) -> dict[str, int]:
    """Count each data quality flag across all student records."""
    counts: Counter[str] = Counter()
    for row in students:
        counts.update(row["flags"])
    return dict(sorted(counts.items()))
