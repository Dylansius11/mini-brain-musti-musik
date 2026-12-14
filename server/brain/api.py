"""FastAPI application for Company Brain Mini (SPEC sections 5 and 9)."""

from __future__ import annotations

import json
import logging
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import yaml
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from brain.agent import BrainAgent
from brain.config import AppConfig, load_config
from brain.llm import LLMError, ModelClient, RateLimitExhaustedError
from brain.matchers import match_query
from brain.payments import clean_payments
from brain.privacy import mask_phones_in_obj, mask_phones_in_text
from brain.proposals import MissingReasonError, NoAuthorityError, ProposalService, ProposalStore
from brain.rules import RulesStore
from brain.schemas import (
    ApproveProposalRequest,
    AskRequest,
    ExtractProposalsRequest,
    MatchNameRequest,
    RejectProposalRequest,
)
from brain.state import StateStore, build_state_store
from brain.students import clean_students, load_teachers, mask_student_for_api, summarize_flags

logger = logging.getLogger(__name__)
WIB = timezone(timedelta(hours=7))
HISTORY_KEY = "ask_history.jsonl"


def _load_sample_questions(gold_path: Path) -> list[dict[str, Any]]:
    """Return ONLY id and text of the 21 sample questions (never expose gold answers)."""
    raw = yaml.safe_load(gold_path.read_text(encoding="utf-8")) or {}
    return [{"id": int(q["id"]), "text": str(q["q"])} for q in raw.get("questions", [])]


def _error_response(
    status_code: int,
    code: str,
    message: str,
    *,
    extra: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body: dict[str, Any] = {
        "error": {
            "code": code,
            "message": mask_phones_in_text(message),
        }
    }
    if extra:
        body.update(extra)
    return JSONResponse(status_code=status_code, content=body, headers=headers)


class _PerIpRateLimiter:
    """In-memory best-effort sliding 60s per-IP courtesy guard (SPEC 9.5)."""

    def __init__(self, limit_per_min: int) -> None:
        self.limit = limit_per_min
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, client_ip: str) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - 60.0
        bucket = self._hits[client_ip]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self.limit:
            retry_after = max(1, int(round(bucket[0] + 60.0 - now)))
            return False, retry_after
        bucket.append(now)
        return True, 0


class AppState:
    """In-memory read-only data and StateStore-backed runtime state."""

    def __init__(
        self,
        config: AppConfig,
        *,
        llm: ModelClient | None = None,
        state_store: StateStore | None = None,
    ) -> None:
        self.config = config
        self.state_store: StateStore = state_store or build_state_store(
            config.state_backend,
            config.state_dir,
        )
        self.teachers = load_teachers(config.data_dir / "teachers.yaml")
        self.students = clean_students(
            config.raw_dir / "students.csv",
            config.data_dir / "teachers.yaml",
        )
        self.payments = clean_payments(config.raw_dir / "payments.csv", self.students)
        self.samples = _load_sample_questions(config.eval_dir / "gold.yaml")
        self.rules_store = RulesStore(
            config.data_dir / "rules.yaml",
            state_store=self.state_store,
        )
        self.llm = llm or ModelClient(config, max_wait_s=15.0)
        self.agent = BrainAgent(
            config,
            self.llm,
            self.rules_store,
            students=self.students,
            teachers=self.teachers,
            payments=self.payments,
        )
        self.proposal_store = ProposalStore(state_store=self.state_store)
        self.proposals = ProposalService(
            config,
            self.llm,
            self.rules_store,
            self.agent,
            state_store=self.state_store,
            proposal_store=self.proposal_store,
            history_key=HISTORY_KEY,
        )

    def append_ask_history(self, entry: dict[str, Any]) -> None:
        safe_entry = mask_phones_in_obj(entry)
        line = json.dumps(safe_entry, ensure_ascii=False)
        existing = self.state_store.get(HISTORY_KEY) or ""
        updated = f"{existing}{line}\n" if (not existing or existing.endswith("\n")) else (
            f"{existing}\n{line}\n"
        )
        self.state_store.put(HISTORY_KEY, updated)

    def reset_state(self) -> None:
        for key in self.state_store.list():
            self.state_store.delete(key)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def create_app(
    config: AppConfig | None = None,
    *,
    llm: ModelClient | None = None,
    state_store: StateStore | None = None,
) -> FastAPI:
    cfg = config or load_config()
    state = AppState(cfg, llm=llm, state_store=state_store)
    limiter = _PerIpRateLimiter(cfg.rate_limit_per_min) if cfg.rate_limit_per_min else None

    app = FastAPI(title="Musti Musik Company Brain Mini", version="0.1.0")
    app.state.brain = state
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(cfg.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    if limiter is not None:
        @app.middleware("http")
        async def _rate_limit_middleware(request: Request, call_next: Any) -> Any:
            path = request.url.path
            if path == "/api/ask" or path.startswith("/api/proposals"):
                allowed, retry_after = limiter.check(_client_ip(request))
                if not allowed:
                    return _error_response(
                        429,
                        "rate_limited",
                        f"Terlalu banyak permintaan. Coba lagi dalam {retry_after} detik.",
                        extra={"retry_after_s": retry_after},
                        headers={"Retry-After": str(retry_after)},
                    )
            return await call_next(request)

    @app.exception_handler(RequestValidationError)
    async def _handle_validation_error(
        _request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        msg = "; ".join(
            f"{'.'.join(str(x) for x in e.get('loc', ()))}: {e.get('msg', '')}"
            for e in exc.errors()
        )
        return _error_response(400, "invalid_request", msg or "Invalid request payload.")

    @app.exception_handler(RateLimitExhaustedError)
    async def _handle_rate_limit(
        _request: Request,
        exc: RateLimitExhaustedError,
    ) -> JSONResponse:
        return _error_response(
            503,
            "rate_limited",
            f"Layanan model sedang penuh. Coba lagi dalam {exc.retry_after_s} detik.",
            extra={"retry_after_s": exc.retry_after_s},
            headers={"Retry-After": str(exc.retry_after_s)},
        )

    @app.exception_handler(LLMError)
    async def _handle_llm_error(_request: Request, exc: LLMError) -> JSONResponse:
        return _error_response(502, "model_error", str(exc))

    @app.get("/api/health")
    def get_health() -> dict[str, Any]:
        default_prof = cfg.get_profile()
        return {
            "ok": True,
            "model": {"profile": default_prof.id, "label": default_prof.label},
            "rules": len(state.rules_store.load_all_raw()),
            "students": len(state.students),
            "payments": len(state.payments),
        }

    @app.get("/api/config")
    def get_config() -> dict[str, Any]:
        return {
            "default_profile": cfg.default_profile,
            "profiles": [
                {"id": p.id, "label": p.label}
                for p in cfg.profiles.values()
            ],
            "today": cfg.today,
        }

    @app.get("/api/samples")
    def get_samples() -> dict[str, Any]:
        return {"questions": state.samples}

    @app.get("/api/people")
    def get_people() -> dict[str, Any]:
        return {"people": list(state.proposals.people.values())}

    @app.get("/api/rules")
    def get_rules(as_of: str | None = None) -> dict[str, Any]:
        effective_as_of = as_of or cfg.today
        return {
            "as_of": effective_as_of,
            "rules": state.rules_store.get_rules(effective_as_of),
        }

    @app.get("/api/sources/{source_id}")
    def get_source(source_id: str, as_of: str | None = None) -> Any:
        sid = source_id.strip().upper()
        effective_as_of = as_of or cfg.today
        if sid.startswith("K"):
            rule = state.rules_store.get_rule(sid, effective_as_of)
            if rule is None:
                return _error_response(404, "not_found", f"Aturan {sid} tidak ditemukan.")
            return {"kind": "rule", "data": rule}
        if sid.startswith("M"):
            for student in state.students:
                if student["id"] == sid:
                    return {"kind": "student", "data": mask_student_for_api(student)}
            return _error_response(404, "not_found", f"Murid {sid} tidak ditemukan.")
        if sid.startswith("P"):
            for payment in state.payments:
                if payment["id"] == sid:
                    return {"kind": "payment", "data": payment}
            return _error_response(404, "not_found", f"Pembayaran {sid} tidak ditemukan.")
        return _error_response(404, "not_found", f"Sumber {sid} tidak dikenali.")

    @app.get("/api/data/students")
    def get_students() -> dict[str, Any]:
        return {
            "rows": [mask_student_for_api(s) for s in state.students],
            "flags_summary": summarize_flags(state.students),
        }

    @app.get("/api/data/payments")
    def get_payments() -> dict[str, Any]:
        return {"rows": state.payments}

    @app.post("/api/data/match-name")
    def post_match_name(body: MatchNameRequest) -> dict[str, Any]:
        return match_query(body.name, state.students, state.teachers)

    @app.post("/api/ask")
    def post_ask(body: AskRequest) -> Any:
        if body.profile and body.profile not in cfg.profiles:
            return _error_response(
                400,
                "invalid_profile",
                f"Profil model '{body.profile}' tidak ditemukan di models.yaml.",
            )
        result = state.agent.ask(
            body.question,
            as_of=body.as_of,
            profile_id=body.profile,
        )
        logger.info(
            "ask profile=%s status=%s calls=%d in=%d out=%d",
            result.usage.profile,
            result.answer.status,
            result.usage.calls,
            result.usage.tokens_in,
            result.usage.tokens_out,
        )
        state.append_ask_history(
            {
                "timestamp": datetime.now(WIB).isoformat(timespec="seconds"),
                "question": body.question,
                "as_of": result.as_of,
                "profile": result.usage.profile,
                "answer": result.answer.model_dump(mode="json"),
            }
        )
        return result.model_dump(mode="json")

    @app.post("/api/proposals/extract")
    def post_extract_proposals(body: ExtractProposalsRequest) -> dict[str, Any]:
        return state.proposals.extract(body.chat)

    @app.get("/api/proposals")
    def get_proposals(status: str | None = None) -> dict[str, Any]:
        return {"proposals": state.proposals.list_proposals(status=status)}

    @app.post("/api/proposals/{proposal_id}/approve")
    def post_approve_proposal(proposal_id: str, body: ApproveProposalRequest) -> Any:
        try:
            return state.proposals.approve(proposal_id, body.decided_by)
        except NoAuthorityError as exc:
            return JSONResponse(
                status_code=403,
                content={"error": "no_authority", "message": mask_phones_in_text(str(exc))},
            )
        except KeyError as exc:
            return _error_response(404, "not_found", str(exc))
        except ValueError as exc:
            return _error_response(409, "conflict", str(exc))

    @app.post("/api/proposals/{proposal_id}/reject")
    def post_reject_proposal(proposal_id: str, body: RejectProposalRequest) -> Any:
        try:
            return state.proposals.reject(proposal_id, body.decided_by, reason=body.reason)
        except NoAuthorityError as exc:
            return JSONResponse(
                status_code=403,
                content={"error": "no_authority", "message": mask_phones_in_text(str(exc))},
            )
        except MissingReasonError as exc:
            return _error_response(400, "invalid_request", str(exc))
        except KeyError as exc:
            return _error_response(404, "not_found", str(exc))
        except ValueError as exc:
            return _error_response(409, "conflict", str(exc))

    @app.post("/api/state/reset")
    def post_state_reset() -> dict[str, Any]:
        state.reset_state()
        return {"ok": True}

    @app.get("/api/eval/results")
    def get_eval_results() -> dict[str, Any]:
        results_path = cfg.eval_dir / "results.json"
        if not results_path.exists():
            return {"results": None}
        return json.loads(results_path.read_text(encoding="utf-8"))

    # Serve built frontend from web/dist when present (SPEC section 5).
    dist_dir = cfg.web_dist_dir
    if dist_dir.exists() and (dist_dir / "index.html").exists():
        assets_dir = dist_dir / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=assets_dir), name="web-assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str) -> Any:
            if full_path.startswith("api/"):
                return _error_response(404, "not_found", "API route not found.")
            candidate = (dist_dir / full_path).resolve()
            if full_path and candidate.is_file() and dist_dir.resolve() in candidate.parents:
                return FileResponse(candidate)
            return FileResponse(dist_dir / "index.html")

    return app


app = create_app()
