"""Payment CSV cleaner and candidate student matcher (SPEC 3.4)."""

from __future__ import annotations

import csv
import re
from pathlib import Path
from typing import Any

from brain.matchers import match_name
from brain.students import normalize_person_name

_WORD_RE = re.compile(r"[a-z0-9]+")
_TRANSFER_PREFIXES = {"trf", "transfer", "bifast", "qris", "va", "ovo", "gopay", "dana"}


def _tokenize(text: str | None) -> list[str]:
    if not text:
        return []
    return _WORD_RE.findall(text.lower())


def _parse_amount(raw: str) -> int:
    digits = "".join(ch for ch in raw if ch.isdigit())
    return int(digits) if digits else 0


def _score_payment_for_student(
    payer: str,
    note: str | None,
    student: dict[str, Any],
) -> tuple[float, list[str]]:
    """Compute a deterministic match score in [0, 1] and Indonesian reasons."""
    s_tokens = normalize_person_name(student["name"]).split()
    if not s_tokens:
        return 0.0, []

    first = s_tokens[0]
    surname = s_tokens[-1] if len(s_tokens) >= 2 else None
    raw_name_parts = student["name"].split()
    raw_surname = raw_name_parts[-1] if len(raw_name_parts) >= 2 else None

    payer_tokens = _tokenize(payer)
    payer_name_tokens = [t for t in payer_tokens if t not in _TRANSFER_PREFIXES]
    note_tokens = _tokenize(note)

    # Exact full name match on payer (e.g. "SINTA DEWI" == "Sinta Dewi")
    if len(s_tokens) >= 2 and payer_name_tokens == s_tokens:
        return 1.0, ["nama pengirim sama dengan nama murid"]

    score = 0.0
    reasons: list[str] = []
    note_matched = False

    # Note signals
    if len(s_tokens) >= 2 and all(tok in note_tokens for tok in s_tokens):
        score += 0.85
        reasons.append(f"catatan memuat nama lengkap '{' '.join(s_tokens)}'")
        note_matched = True
    elif len(s_tokens) == 1 and first in note_tokens:
        score += 0.72
        reasons.append(f"catatan menyebut '{first}' (nama murid satu kata)")
        note_matched = True
    elif len(s_tokens) >= 2 and first in note_tokens:
        score += 0.65
        reasons.append(f"catatan menyebut nama depan '{first}'")
        note_matched = True

    # Payer signals
    payer_initial_hit = False
    if surname and first in payer_name_tokens:
        single_letters = [t for t in payer_name_tokens if len(t) == 1]
        if surname[0] in single_letters:
            payer_initial_hit = True
            score += 0.25 if note_matched else 0.82
            reasons.append(
                f"inisial '{surname[0].upper()}' cocok dengan {raw_surname}"
            )

    if not payer_initial_hit and first in payer_name_tokens:
        if note_matched:
            score += 0.10
        else:
            score += 0.62
        reasons.append(f"pengirim menyebut '{first.upper()}'")
        if not note:
            reasons.append("tanpa catatan transfer")

    if surname and surname in payer_name_tokens:
        score += 0.12
        reasons.append(f"nama belakang pengirim '{surname}' sama dengan murid")

    return round(min(score, 1.0), 2), reasons


def _classify_candidates(candidates: list[dict[str, Any]]) -> str:
    """Classify payment match quality per SPEC 3.4."""
    if not candidates:
        return "none"
    if len(candidates) >= 2 and (candidates[0]["score"] - candidates[1]["score"]) <= 0.15:
        return "ambiguous"
    if len(candidates) == 1 and candidates[0]["score"] >= 0.80:
        return "confident"
    return "weak"


def clean_payments(csv_path: Path, students: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Load, clean, and match payments.csv against cleaned students (SPEC 3.4)."""
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        raw_rows = list(csv.DictReader(f))

    cleaned: list[dict[str, Any]] = []
    for idx, row in enumerate(raw_rows, start=1):
        pid = f"P{idx:02d}"
        raw_date = row["Tanggal"].strip()
        raw_payer = row["Nama pengirim"].strip()
        raw_amount = row["Nominal"].strip()
        raw_note = row["Berita transfer"].strip()
        note_clean = raw_note if raw_note else None

        candidates: list[dict[str, Any]] = []
        for student in students:
            score, reasons = _score_payment_for_student(raw_payer, note_clean, student)
            if score >= 0.50:
                candidates.append(
                    {
                        "student_id": student["id"],
                        "score": score,
                        "reasons": reasons,
                    }
                )
        candidates.sort(key=lambda c: (-c["score"], c["student_id"]))

        cleaned.append(
            {
                "id": pid,
                "date": raw_date,
                "payer": raw_payer,
                "amount": _parse_amount(raw_amount),
                "note": note_clean,
                "match": _classify_candidates(candidates),
                "candidates": candidates,
                "raw": {
                    "payer": raw_payer,
                    "amount": raw_amount,
                    "note": raw_note,
                },
            }
        )

    return cleaned


def find_payments(
    payments: list[dict[str, Any]],
    students: list[dict[str, Any]],
    *,
    student_name: str | None = None,
    student_id: str | None = None,
    payer: str | None = None,
    month: str | None = None,
) -> dict[str, Any]:
    """Filter payments for the agent tool (SPEC 3.6)."""
    pool = list(payments)

    if month:
        m = month.strip()
        if len(m) == 2 and m.isdigit():
            pool = [p for p in pool if p["date"][5:7] == m]
        else:
            pool = [p for p in pool if p["date"].startswith(m)]

    if payer:
        q = payer.strip().lower()
        pool = [p for p in pool if q in p["payer"].lower()]

    if student_id:
        sid = student_id.strip().upper()
        pool = [p for p in pool if any(c["student_id"] == sid for c in p["candidates"])]

    if student_name:
        nm = match_name(student_name, students)
        target_ids = {m["id"] for m in nm["matches"]}
        if not target_ids:
            target_ids = {n["id"] for n in nm["near"]}
        q_tokens = _tokenize(student_name)

        def _matches_name(p: dict[str, Any]) -> bool:
            if any(c["student_id"] in target_ids for c in p["candidates"]):
                return True
            haystack = set(_tokenize(p["payer"]) + _tokenize(p["note"]))
            return bool(q_tokens) and all(tok in haystack for tok in q_tokens)

        pool = [p for p in pool if _matches_name(p)]

    compact = [
        {
            "id": p["id"],
            "date": p["date"],
            "payer": p["payer"],
            "amount": p["amount"],
            "note": p["note"],
            "match": p["match"],
            "candidates": p["candidates"],
        }
        for p in pool
    ]
    return {"count": len(compact), "payments": compact}
