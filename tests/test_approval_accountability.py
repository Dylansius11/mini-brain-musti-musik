"""Offline contract tests for approval authority and version accountability."""

from datetime import datetime

from fastapi.testclient import TestClient

from brain.api import create_app
from brain.config import load_config
from brain.rules import RulesStore
from brain.state import FileStore


def test_approval_authority_and_persistent_inbox(tmp_path, monkeypatch):
    cfg = load_config()
    app = create_app(cfg, state_store=FileStore(tmp_path))
    service = app.state.brain.proposals
    monkeypatch.setattr(service, "_find_impacted_questions", lambda _rid: [])
    base = {
        "status": "pending", "op": "amend", "rule_id": "K06",
        "new_status": None, "new_text": "Free trial berlangsung 25 menit.",
        "effective_from": "2026-12-15", "proposer": "Head Sales",
        "authority_ok": True, "evidence": {"time": "10.10", "quote": "jadi 25 menit"},
        "rationale": "Ubah durasi.", "created_at": "2026-12-14T10:10:00+07:00",
        "decided_by": None, "decided_at": None, "reason": None,
    }
    service.store.save_all([
        {**base, "id": "p_01"},
        {**base, "id": "p_02", "op": "add", "rule_id": "K21"},
        {**base, "id": "p_03"},
    ])
    with TestClient(app) as client:
        assert client.get("/api/people").json() == {"people": [
            {"name": "Head Sales", "role": "head_sales",
             "can_decide": ["trial", "sales", "pricing", "messaging"]},
            {"name": "Founder", "role": "founder", "can_decide": ["*"]},
            {"name": "Admin A", "role": "admin", "can_decide": []},
            {"name": "Admin B", "role": "admin", "can_decide": []},
        ]}
        denied = client.post("/api/proposals/p_01/approve", json={"decided_by": "Admin A"})
        assert denied.status_code == 403
        assert denied.json() == {
            "error": "no_authority",
            "message": "Admin A (peran: admin) tidak berwenang untuk domain trial.",
        }
        for person, pid in [("Head Sales", "p_02"), ("Nobody", "p_01")]:
            response = client.post(f"/api/proposals/{pid}/approve", json={"decided_by": person})
            assert response.status_code == 403
        response = client.post(
            "/api/proposals/p_03/reject", json={"decided_by": "Admin B", "reason": "Tidak"}
        )
        assert response.status_code == 403
        for reason in [None, "  "]:
            body = {"decided_by": "Head Sales"}
            if reason is not None:
                body["reason"] = reason
            response = client.post("/api/proposals/p_03/reject", json=body)
            assert response.status_code == 400
            assert response.json() == {
                "error": {"code": "invalid_request", "message": "Alasan penolakan wajib diisi."}
            }
        rejected = client.post(
            "/api/proposals/p_03/reject",
            json={"decided_by": "Head Sales", "reason": "Tunggu konfirmasi"},
        )
        assert rejected.json()["proposal"]["reason"] == "Tunggu konfirmasi"
        approved = client.post("/api/proposals/p_01/approve", json={"decided_by": " head sales "})
        assert approved.status_code == 200
        proposal = approved.json()["proposal"]
        assert proposal["decided_by"] == "Head Sales"
        assert datetime.fromisoformat(proposal["decided_at"]).utcoffset().total_seconds() == 25200
        rules = client.get("/api/rules").json()["rules"]
        version = next(r for r in rules if r["id"] == "K06")["versions"][-1]
        assert (version["decided_by"], version["decided_at"], version["proposal_id"]) == (
            "Head Sales", proposal["decided_at"], "p_01"
        )
        source = client.get("/api/sources/K06").json()["data"]
        assert source["versions"][-1] == version
        added = client.post("/api/proposals/p_02/approve", json={"decided_by": "Founder"})
        assert added.status_code == 200
        added_rules = client.get("/api/rules").json()["rules"]
        added_version = next(r for r in added_rules if r["id"] == "K21")["versions"][0]
        assert added_version["proposal_id"] == "p_02"
        assert added_version["decided_by"] == "Founder"
    restarted = create_app(cfg, state_store=FileStore(tmp_path))
    with TestClient(restarted) as client:
        inbox = {p["id"]: p for p in client.get("/api/proposals").json()["proposals"]}
        assert inbox["p_01"] == proposal
        assert inbox["p_03"]["reason"] == "Tunggu konfirmasi"
        assert inbox["p_03"]["decided_by"] == "Head Sales"
        assert inbox["p_03"]["decided_at"]
        assert inbox["p_03"]["created_at"] == base["created_at"]


def test_audit_metadata_does_not_change_prompt(tmp_path):
    cfg = load_config()
    plain = RulesStore(cfg.data_dir / "rules.yaml", state_store=FileStore(tmp_path / "plain"))
    audited = RulesStore(cfg.data_dir / "rules.yaml", state_store=FileStore(tmp_path / "audited"))
    version = {"effective_from": "2026-12-15", "status": "active", "text": "Teks baru."}
    plain.append_version("K06", **version)
    audited.append_version(
        "K06", **version, decided_by="Head Sales",
        decided_at="2026-12-14T10:00:00+07:00", proposal_id="p_01"
    )
    for as_of in ("2026-12-14", "2026-12-15"):
        assert plain.format_for_prompt(as_of).encode() == audited.format_for_prompt(as_of).encode()
