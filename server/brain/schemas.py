"""Pydantic v2 schemas matching SPEC.md and docs/fixtures/*.json."""

from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from brain.privacy import mask_phones_in_text

_SOURCE_ID_RE = re.compile(r"^[KMP]\d{2,}$")


class Candidate(BaseModel):
    id: str
    label: str
    detail: str = ""

    @field_validator("id")
    @classmethod
    def _clean_id(cls, v: str) -> str:
        return v.strip().upper()

    @field_validator("label", "detail")
    @classmethod
    def _mask_text(cls, v: str) -> str:
        return mask_phones_in_text(v.strip())


class Position(BaseModel):
    source: str
    says: str

    @field_validator("source")
    @classmethod
    def _clean_source(cls, v: str) -> str:
        return v.strip().upper()

    @field_validator("says")
    @classmethod
    def _mask_says(cls, v: str) -> str:
        return mask_phones_in_text(v.strip())


class Answer(BaseModel):
    status: Literal["answered", "unknown", "conflict", "ambiguous"]
    verdict: Literal["yes", "no"] | None = None
    answer: str = Field(..., min_length=1)
    sources: list[str] = Field(default_factory=list)
    candidates: list[Candidate] = Field(default_factory=list)
    positions: list[Position] = Field(default_factory=list)
    notes: str | None = None

    @field_validator("verdict", mode="before")
    @classmethod
    def _clean_verdict(cls, v: Any) -> Any:
        if v is None:
            return None
        text = str(v).strip().lower()
        if text in {"", "none", "null", "n/a"}:
            return None
        return text

    @field_validator("answer")
    @classmethod
    def _clean_answer(cls, v: str) -> str:
        text = mask_phones_in_text(v.strip())
        if not text:
            raise ValueError("answer must not be empty")
        return text

    @field_validator("notes")
    @classmethod
    def _clean_notes(cls, v: str | None) -> str | None:
        if v is None:
            return None
        text = mask_phones_in_text(v.strip())
        return text or None

    @field_validator("sources")
    @classmethod
    def _clean_sources(cls, v: list[str]) -> list[str]:
        seen: list[str] = []
        for raw in v:
            sid = str(raw).strip().upper()
            if not _SOURCE_ID_RE.match(sid):
                raise ValueError(f"Invalid source id '{raw}'; expected K/M/P followed by digits")
            if sid not in seen:
                seen.append(sid)
        return seen

    @model_validator(mode="after")
    def _check_semantics(self) -> Answer:
        if self.status == "answered" and len(self.sources) == 0:
            raise ValueError("status='answered' requires at least one supporting id in sources")
        if self.status != "answered" and self.verdict is not None:
            raise ValueError("verdict must be null when status is not 'answered'")
        if self.status == "conflict" and len(self.positions) < 2:
            raise ValueError("status='conflict' requires at least 2 entries in positions")
        if self.status == "ambiguous" and len(self.candidates) < 2:
            raise ValueError("status='ambiguous' requires at least 2 entries in candidates")
        return self


class TraceStep(BaseModel):
    tool: str
    args: dict[str, Any] = Field(default_factory=dict)
    result_summary: str


class UsageStats(BaseModel):
    profile: str
    model: str
    calls: int
    tokens_in: int
    tokens_out: int
    latency_ms: int


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1)
    as_of: str | None = None
    profile: str | None = None


class AskResponse(BaseModel):
    answer: Answer
    trace: list[TraceStep] = Field(default_factory=list)
    usage: UsageStats
    as_of: str


class MatchNameRequest(BaseModel):
    name: str = Field(..., min_length=1)


class ExtractProposalsRequest(BaseModel):
    chat: str = Field(..., min_length=1)


class ApproveProposalRequest(BaseModel):
    decided_by: str = Field(..., min_length=1)


class RejectProposalRequest(BaseModel):
    decided_by: str = Field(..., min_length=1)
    reason: str | None = None
