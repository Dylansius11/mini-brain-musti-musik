"""Offline tests for proposal extraction post-validation, approval, rejection, and reset."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx
from fastapi.testclient import TestClient

from brain.agent import BrainAgent
from brain.api import create_app
from brain.config import load_config
from brain.llm import ModelClient
from brain.proposals import ProposalService, ProposalStore, parse_chat_excerpt
from brain.rules import RulesStore
from brain.state import FileStore


def test_parse_chat_excerpt_12_des() -> None:
    root = Path(__file__).resolve().parents[1]
    chat = (root / "data" / "raw" / "chat_admin_2026-12-12.txt").read_text(encoding="utf-8")
    chat_date, lines = parse_chat_excerpt(chat, "2026-12-14")
    assert chat_date == "2026-12-12"
    assert len(lines) == 9
    assert lines[0]["time"] == "09.02"
    assert lines[0]["speaker"] == "Admin A"
    assert lines[3]["time"] == "09.52"
    assert lines[3]["speaker"] == "Head Sales"


def test_post_validation_enforces_authority_and_diff(tmp_path: Path) -> None:
    cfg = load_config()
    rules = RulesStore(cfg.data_dir / "rules.yaml", tmp_path / "rules.overlay.yaml")
    llm = ModelClient(
        cfg,
        transport=httpx.MockTransport(lambda _r: httpx.Response(200, json={})),
        keys=[("GROQ_API_KEY", "test-key")],
    )
    agent = BrainAgent(cfg, llm, rules)
    service = ProposalService(
        cfg,
        llm,
        rules,
        agent,
        proposal_store=ProposalStore(tmp_path / "proposals.json"),
        history_path=tmp_path / "ask_history.jsonl",
    )

    chat = (cfg.raw_dir / "chat_admin_2026-12-12.txt").read_text(encoding="utf-8")
    chat_date, lines = parse_chat_excerpt(chat, cfg.today)

    # Simulate a model that wrongly promotes Admin B (10.30) as a proposal
    raw_model_out = {
        "proposals": [
            {
                "op": "set_status",
                "rule_id": "K09",
                "new_status": "on_hold",
                "new_text": None,
                "effective_from": "2026-12-12",
                "proposer": "Head Sales",
                "evidence_time": "09.52",
                "evidence_quote": lines[3]["text"],
                "rationale": "Catatan rapat marketing belum final.",
            },
            {
                "op": "amend",
                "rule_id": "K06",
                "new_status": None,
                "new_text": (
                    "Free trial berlangsung 25 menit. Jangan tawarkan diskon atau paket di luar "
                    "daftar harga. One on one 5 menit dengan admin sebelum trial tidak dipakai "
                    "lagi."
                ),
                "effective_from": "2026-12-15",
                "proposer": "Head Sales",
                "evidence_time": "10.10",
                "evidence_quote": lines[4]["text"],
                "rationale": "Durasi diubah jadi 25 menit mulai 15 Des.",
            },
            {
                # Unauthorized speaker! Code-side validation must demote to no_authority.
                "op": "amend",
                "rule_id": "K08",
                "new_status": None,
                "new_text": "Trial hari minggu ditiadakan.",
                "effective_from": "2026-12-12",
                "proposer": "Admin B",
                "evidence_time": "10.30",
                "evidence_quote": lines[6]["text"],
                "rationale": "Usulan admin.",
            },
        ],
        "ignored": [
            {
                "time": "09.02",
                "speaker": "Admin A",
                "text": lines[0]["text"],
                "reason": "chatter",
                "explanation": "Obrolan biasa.",
            },
            {
                "time": "09.05",
                "speaker": "Head Sales",
                "text": lines[1]["text"],
                "reason": "chatter",
                "explanation": "Ucapan terima kasih.",
            },
            {
                "time": "09.40",
                "speaker": "Admin B",
                "text": lines[2]["text"],
                "reason": "question_not_decision",
                "explanation": "Pertanyaan admin.",
            },
            {
                "time": "10.12",
                "speaker": "Admin A",
                "text": lines[5]["text"],
                "reason": "acknowledgement",
                "explanation": "Konfirmasi.",
            },
            {
                "time": "10.31",
                "speaker": "Head Sales",
                "text": lines[7]["text"],
                "reason": "deferred_to_meeting",
                "explanation": "Ditunda ke weekly.",
            },
            {
                "time": "11.00",
                "speaker": "Admin A",
                "text": lines[8]["text"],
                "reason": "chatter",
                "explanation": "Obrolan non-aturan.",
            },
        ],
    }

    proposals, ignored = service.validate_extraction(raw_model_out, lines, chat_date)
    assert len(proposals) == 2
    assert proposals[0]["rule_id"] == "K09"
    assert proposals[0]["op"] == "set_status"
    assert proposals[0]["diff"] == {"from": "status: active", "to": "status: on_hold"}

    assert proposals[1]["rule_id"] == "K06"
    assert proposals[1]["op"] == "amend"
    assert proposals[1]["diff"] == {
        "from": "Free trial berlangsung 20 menit.",
        "to": "Free trial berlangsung 25 menit.",
    }

    # Admin B 10.30 was demoted to ignored with no_authority!
    assert len(ignored) == 7
    ign_by_time = {i["time"]: i["reason"] for i in ignored}
    assert ign_by_time["10.30"] == "no_authority"


def test_approve_reject_and_reset_api_flow(tmp_path: Path) -> None:
    cfg = load_config()
    call_idx = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal call_idx
        call_idx += 1
        body = json.loads(request.content.decode("utf-8"))
        sys_msg = body["messages"][0]["content"]
        # When K09 is on_hold, return answered yes; otherwise conflict
        if "on_hold sejak 2026-12-12" in sys_msg:
            ans: dict[str, Any] = {
                "status": "answered",
                "verdict": "yes",
                "answer": "Boleh asal isi kuis grading dan kirim video (K08).",
                "sources": ["K08"],
            }
        else:
            ans = {
                "status": "conflict",
                "verdict": None,
                "answer": "Ada konflik antara K08 dan K09.",
                "sources": ["K08", "K09"],
                "positions": [
                    {"source": "K08", "says": "600-799 rb boleh dengan syarat."},
                    {"source": "K09", "says": "Hanya 800 rb ke atas."},
                ],
            }
        return httpx.Response(
            200,
            json={
                "model": "openai/gpt-oss-120b",
                "choices": [
                    {
                        "finish_reason": "tool_calls",
                        "message": {
                            "role": "assistant",
                            "content": None,
                            "tool_calls": [
                                {
                                    "id": f"c_{call_idx}",
                                    "type": "function",
                                    "function": {"name": "answer", "arguments": json.dumps(ans)},
                                }
                            ],
                        },
                    }
                ],
                "usage": {"prompt_tokens": 1800, "completion_tokens": 110},
            },
        )

    llm = ModelClient(
        cfg,
        transport=httpx.MockTransport(handler),
        keys=[("GROQ_API_KEY", "test-key")],
    )
    app = create_app(cfg, llm=llm, state_store=FileStore(tmp_path))
    brain_state = app.state.brain

    # Seed two pending proposals in store
    brain_state.proposal_store.save_all(
        [
            {
                "id": "p_01",
                "status": "pending",
                "op": "set_status",
                "rule_id": "K09",
                "new_status": "on_hold",
                "new_text": None,
                "effective_from": "2026-12-12",
                "proposer": "Head Sales",
                "authority_ok": True,
                "evidence": {"time": "09.52", "quote": "abaikan dulu"},
                "rationale": "Belum final.",
                "created_at": "2026-12-14T14:20:00+07:00",
                "decided_at": None,
                "decided_by": None,
                "diff": {"from": "status: active", "to": "status: on_hold"},
            },
            {
                "id": "p_02",
                "status": "pending",
                "op": "amend",
                "rule_id": "K06",
                "new_status": None,
                "new_text": "Free trial berlangsung 25 menit.",
                "effective_from": "2026-12-15",
                "proposer": "Head Sales",
                "authority_ok": True,
                "evidence": {"time": "10.10", "quote": "jadi 25 menit"},
                "rationale": "Ubah durasi.",
                "created_at": "2026-12-14T14:20:00+07:00",
                "decided_at": None,
                "decided_by": None,
                "diff": {"from": "20 menit", "to": "25 menit"},
            },
        ]
    )

    with TestClient(app) as client:
        # Reject p_02 leaves overlay untouched
        rej = client.post(
            "/api/proposals/p_02/reject",
            json={"decided_by": "Head Sales", "reason": "Tunggu konfirmasi"},
        )
        assert rej.status_code == 200
        assert rej.json()["proposal"]["status"] == "rejected"
        assert not (tmp_path / "rules.overlay.yaml").exists()

        # Approve p_01 writes overlay and re-asks Q6
        appr = client.post("/api/proposals/p_01/approve", json={"decided_by": "Head Sales"})
        assert appr.status_code == 200
        data = appr.json()
        assert data["proposal"]["status"] == "approved"
        assert data["rules_changed"] == ["K09"]
        assert data["impact"]["changed_ids"] == [6]
        assert data["impact"]["reasked"][0]["changed"] is True
        assert (tmp_path / "rules.overlay.yaml").exists()

        # Re-approving returns 409 conflict
        dup = client.post("/api/proposals/p_01/approve", json={"decided_by": "Head Sales"})
        assert dup.status_code == 409

        # State reset clears overlay and proposals
        reset = client.post("/api/state/reset")
        assert reset.status_code == 200
        assert not (tmp_path / "rules.overlay.yaml").exists()
        assert client.get("/api/proposals").json() == {"proposals": []}


def test_extraction_deduplicates_and_recreates_rejected(tmp_path: Path) -> None:
    cfg = load_config()
    text = "Free trial berlangsung 25 menit."
    lines = [
        {
            "kind": "proposal",
            "time": "09.52",
            "op": "amend",
            "rule_id": "K06",
            "new_text": text,
        },
        {
            "kind": "proposal",
            "time": "10.10",
            "op": "set_status",
            "rule_id": "K09",
            "new_status": "on_hold",
        },
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        assert body["temperature"] == 0
        return httpx.Response(
            200,
            json={
                "choices": [
                    {"message": {"role": "assistant", "content": json.dumps({"lines": lines})}}
                ],
            },
        )

    llm = ModelClient(
        cfg, transport=httpx.MockTransport(handler), keys=[("GROQ_API_KEY", "test-key")]
    )
    app = create_app(cfg, llm=llm, state_store=FileStore(tmp_path))
    service = app.state.brain.proposals
    chat = "09.52 Head Sales: Ubah trial.\n10.10 Head Sales: Tahan aturan."
    with TestClient(app) as client:
        first = client.post("/api/proposals/extract", json={"chat": chat}).json()["proposals"]
        assert [p["id"] for p in first] == ["p_01", "p_02"]
        assert [p["already_known"] for p in first] == [False, False]

        lines[0]["new_text"] = "Free  trial berlangsung\n25 menit."
        second = client.post("/api/proposals/extract", json={"chat": chat}).json()["proposals"]
        assert [p["id"] for p in second] == ["p_01", "p_02"]
        assert all(p["already_known"] for p in second)
        inbox = client.get("/api/proposals").json()["proposals"]
        assert len(inbox) == 2
        assert all("already_known" not in p for p in inbox)

        rejected = client.post(
            "/api/proposals/p_01/reject",
            json={"decided_by": "Head Sales", "reason": "Tunggu konfirmasi"},
        )
        assert rejected.status_code == 200
        third = client.post("/api/proposals/extract", json={"chat": chat}).json()["proposals"]
        assert [p["id"] for p in third] == ["p_03", "p_02"]
        assert [p["already_known"] for p in third] == [False, True]

        monkey_proposals = service.store.load_all()
        monkey_proposals[2]["status"] = "approved"
        service.store.save_all(monkey_proposals)
        service.rules_store.append_version(
            "K06", effective_from=cfg.today, status="active", text=text
        )
        fourth = client.post("/api/proposals/extract", json={"chat": chat}).json()["proposals"]
        assert [p["id"] for p in fourth] == ["p_03", "p_02"]
        assert all(p["already_known"] for p in fourth)
        assert len(service.store.load_all()) == 3


def test_extraction_deduplicates_within_response(tmp_path: Path) -> None:
    cfg = load_config()
    line = {
        "kind": "proposal",
        "time": "09.52",
        "op": "amend",
        "rule_id": "K06",
        "new_text": "Free trial berlangsung 25 menit.",
    }

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "role": "assistant",
                            "content": json.dumps({"lines": [line, line]}),
                        }
                    }
                ]
            },
        )

    llm = ModelClient(
        cfg, transport=httpx.MockTransport(handler), keys=[("GROQ_API_KEY", "test-key")]
    )
    app = create_app(cfg, llm=llm, state_store=FileStore(tmp_path))
    with TestClient(app) as client:
        result = client.post(
            "/api/proposals/extract", json={"chat": "09.52 Head Sales: Ubah trial."}
        ).json()["proposals"]
        assert [p["id"] for p in result] == ["p_01", "p_01"]
        assert [p["already_known"] for p in result] == [False, True]
        assert len(client.get("/api/proposals").json()["proposals"]) == 1
