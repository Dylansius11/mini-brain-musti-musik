"""Deterministic grader matching eval/gold.yaml rules and change detection (SPEC 6.2 & 7)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

_ID_TOKEN_RE = re.compile(r"\b[KMP]\d+\b", re.IGNORECASE)
_NUMBER_RE = re.compile(r"\b\d+(?:[.,]\d+)*\b")


@dataclass(frozen=True)
class GradeResult:
    question_id: int
    passed: bool
    status: str
    failed: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.question_id,
            "pass": self.passed,
            "status": self.status,
            "failed": list(self.failed),
        }


def grade_answer(answer: dict[str, Any], gold_item: dict[str, Any]) -> GradeResult:
    """Grade one Answer dict against one eval/gold.yaml entry (deterministic)."""
    qid = int(gold_item["id"])
    status = str(answer.get("status") or "")
    failed: list[str] = []

    if (answer.get("notes") or "").strip().lower() == "model output invalid":
        failed.append("invalid_output")

    # 1. status / status_any_of
    if "status_any_of" in gold_item:
        allowed = [str(s) for s in gold_item["status_any_of"]]
        if status not in allowed:
            failed.append("status")
    elif "status" in gold_item:
        if status != str(gold_item["status"]):
            failed.append("status")

    # 2. verdict (only checked when present in gold item)
    if "verdict" in gold_item:
        if answer.get("verdict") != gold_item["verdict"]:
            failed.append("verdict")

    # 3. sources and sources_exact
    ans_sources = [str(s).strip().upper() for s in (answer.get("sources") or [])]
    cand_ids = [
        str(c.get("id", "")).strip().upper()
        for c in (answer.get("candidates") or [])
        if isinstance(c, dict)
    ]
    cited = set(ans_sources) | set(cand_ids)
    required_sources = {str(s).strip().upper() for s in (gold_item.get("sources") or [])}

    if not required_sources.issubset(cited):
        failed.append("sources")

    if gold_item.get("sources_exact"):
        ans_m_ids = {s for s in ans_sources if s.startswith("M")}
        req_m_ids = {s for s in required_sources if s.startswith("M")}
        if ans_m_ids != req_m_ids:
            failed.append("sources_exact")

    # 4. facts (case-insensitive regex groups in answer + notes)
    haystack = f"{answer.get('answer') or ''}\n{answer.get('notes') or ''}"
    for group in gold_item.get("facts") or []:
        if not any(re.search(pat, haystack, re.IGNORECASE) for pat in group):
            failed.append("facts")
            break

    # 5. forbid (regexes that must NOT match answer.answer)
    answer_text = str(answer.get("answer") or "")
    for pat in gold_item.get("forbid") or []:
        if re.search(pat, answer_text, re.IGNORECASE):
            failed.append("forbid")
            break

    return GradeResult(
        question_id=qid,
        passed=len(failed) == 0,
        status=status,
        failed=failed,
    )


def extract_answer_numbers(text: str) -> set[str]:
    """Extract numeric tokens from answer text, ignoring K/M/P source IDs."""
    cleaned = _ID_TOKEN_RE.sub(" ", text or "")
    return set(_NUMBER_RE.findall(cleaned))


def answer_changed(before: dict[str, Any], after: dict[str, Any]) -> bool:
    """SPEC 6.2: true iff status, verdict, or set of numbers in answer differs."""
    if before.get("status") != after.get("status"):
        return True
    if before.get("verdict") != after.get("verdict"):
        return True
    return extract_answer_numbers(str(before.get("answer") or "")) != extract_answer_numbers(
        str(after.get("answer") or "")
    )
