"""Contract tests for student cleaning and K19 phone masking."""

from __future__ import annotations

import json
from pathlib import Path

from brain.privacy import mask_phones_in_text, mask_raw_phone, redact_secrets
from brain.students import clean_students, mask_student_for_api, summarize_flags


def test_clean_students_matches_internal_fixture() -> None:
    root = Path(__file__).resolve().parents[1]
    expected = json.loads(
        (root / "docs" / "fixtures" / "students.clean.internal.json").read_text(encoding="utf-8")
    )
    actual_rows = clean_students(
        root / "data" / "raw" / "students.csv",
        root / "data" / "teachers.yaml",
    )
    assert {"rows": actual_rows} == expected


def test_public_students_matches_masked_fixture() -> None:
    root = Path(__file__).resolve().parents[1]
    expected = json.loads(
        (root / "docs" / "fixtures" / "students.clean.json").read_text(encoding="utf-8")
    )
    internal_rows = clean_students(
        root / "data" / "raw" / "students.csv",
        root / "data" / "teachers.yaml",
    )
    public_payload = {
        "rows": [mask_student_for_api(r) for r in internal_rows],
        "flags_summary": summarize_flags(internal_rows),
    }
    assert public_payload == expected
    # Ensure no full phone appears anywhere in the serialized public payload.
    serialized = json.dumps(public_payload)
    for row in internal_rows:
        assert row["phone"] not in serialized
        assert row["raw"]["phone"] not in serialized


def test_privacy_helpers() -> None:
    assert mask_raw_phone("+62 812-0000-0102") == "+** ***-****-0102"
    assert mask_phones_in_text("Hubungi 0812-0000-0109 atau +62 812-0000-0102 ya") == (
        "Hubungi 0812****0109 atau 0812****0102 ya"
    )
    assert redact_secrets("key=" + "gsk" + "_abc123XYZ") == "key=[REDACTED_KEY]"
