"""Chat proposal extraction, post-validation, approval, and impact re-ask (SPEC section 6)."""

from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import yaml

from brain.agent import BrainAgent
from brain.config import AppConfig
from brain.grader import answer_changed
from brain.llm import ModelClient
from brain.privacy import mask_phones_in_text
from brain.rules import RulesStore
from brain.state import FileStore, MemoryStore, StateStore

WIB = timezone(timedelta(hours=7))

IGNORED_REASONS = {
    "chatter",
    "acknowledgement",
    "question_not_decision",
    "no_authority",
    "deferred_to_meeting",
    "already_covered",
}

_MONTH_MAP = {
    "jan": 1, "januari": 1, "january": 1,
    "feb": 2, "februari": 2, "february": 2,
    "mar": 3, "maret": 3, "march": 3,
    "apr": 4, "april": 4,
    "mei": 5, "may": 5,
    "jun": 6, "juni": 6, "june": 6,
    "jul": 7, "juli": 7, "july": 7,
    "agu": 8, "ags": 8, "agustus": 8, "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "okt": 10, "oktober": 10, "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "des": 12, "desember": 12, "dec": 12, "december": 12,
}

_CHAT_LINE_RE = re.compile(r"^(\d{1,2}[.:]\d{2})\s+([^:]+?):\s*(.+)$")
_HEADER_DATE_RE = re.compile(r"(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})")
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

EXTRACTOR_SYSTEM_PROMPT = (
    "Kamu adalah sistem ekstraksi usulan perubahan aturan perusahaan dari potongan chat tim.\n"
    "Klasifikasikan SETIAP baris chat sebagai `proposal` atau `ignored`, lalu kembalikan "
    "HANYA JSON valid berbentuk:\n"
    "{\n"
    "  \"lines\": [\n"
    "    {\n"
    "      \"time\": \"HH.MM persis seperti di chat\",\n"
    "      \"kind\": \"proposal\" atau \"ignored\",\n"
    "      \"op\": \"set_status\" | \"amend\" | \"add\" | \"retire\" | null,\n"
    "      \"rule_id\": \"K..\" atau null,\n"
    "      \"new_status\": \"active\" | \"on_hold\" | \"retired\" | null,\n"
    "      \"new_text\": \"teks lengkap aturan baru/revisi\" atau null,\n"
    "      \"effective_from\": \"YYYY-MM-DD\" atau null,\n"
    "      \"rationale\": \"alasan singkat 1 kalimat (bahasa Indonesia)\" atau null,\n"
    "      \"reason\": \"chatter\" | \"acknowledgement\" | \"question_not_decision\" | "
    "\"no_authority\" | \"deferred_to_meeting\" | \"already_covered\" | null,\n"
    "      \"explanation\": \"penjelasan 1 kalimat (bahasa Indonesia) jika ignored\" atau null\n"
    "    }\n"
    "  ]\n"
    "}\n\n"
    "Pedoman klasifikasi (baca SELURUH kalimat di setiap baris, termasuk kalimat kedua):\n"
    "1. Suatu baris menjadi `proposal` HANYA jika pembicara berwenang untuk domain aturan "
    "tersebut (lihat tabel kewenangan) DAN baris menyatakan keputusan yang mengubah teks atau "
    "status suatu aturan.\n"
    "2. Cocokkan rujukan di chat ke NAMA DOKUMEN (`source`) maupun ISI TEKS aturan.\n"
    "   Jika pembicara berwenang menyatakan suatu aturan/catatan rapat/dokumen sumber yang "
    "sedang `active` itu belum final, ditahan, atau diminta diabaikan sementara, itu WAJIB "
    "menjadi `proposal` dengan `op: \"set_status\"`, `new_status: \"on_hold\"`, `new_text: null` "
    "untuk `rule_id` yang cocok, meskipun kalimat lain di baris yang sama mengacu pada aturan "
    "lain yang tetap berlaku.\n"
    "3. Untuk `amend`, `new_text` WAJIB mempertahankan seluruh kalimat lain dari aturan saat "
    "ini dan HANYA mengubah fakta yang diputuskan.\n"
    "4. `effective_from` memakai tanggal mulai yang disebut di chat (tahun sama dengan tanggal "
    "chat); jika tidak disebut, gunakan tanggal chat.\n"
    "5. Untuk baris `ignored`, pilih `reason` paling tepat:\n"
    "   - `chatter`: obrolan operasional biasa, sapaan, topik di luar aturan, ATAU balasan "
    "singkat/terima kasih terhadap baris `chatter` sebelumnya (bukan balasan atas keputusan "
    "aturan)\n"
    "   - `acknowledgement`: konfirmasi singkat (seperti 'siap') yang langsung membalas baris "
    "`proposal` atau instruksi perubahan aturan\n"
    "   - `question_not_decision`: pertanyaan yang menanyakan isi aturan yang berlaku saat ini "
    "(bukan usulan perubahan)\n"
    "   - `no_authority`: ide, saran, atau usulan mengubah/menambah/menghapus aturan dari "
    "pembicara yang tidak berwenang (`can_decide=[]`), meskipun berbentuk kalimat tanya "
    "seperti 'gimana kalau...'. Jangan beri label `question_not_decision` jika isinya adalah "
    "usulan perubahan aturan oleh pihak tanpa kewenangan.\n"
    "   - `deferred_to_meeting`: keputusan ditunda untuk dibahas di rapat/weekly\n"
    "   - `already_covered`: keputusan sudah 100% tercakup tanpa mengubah teks maupun status "
    "aturan mana pun"
)


def load_people_authority(path: Path) -> dict[str, dict[str, Any]]:
    """Load speaker authority rules from data/people.yaml keyed by lowercased name."""
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    people: dict[str, dict[str, Any]] = {}
    for item in raw.get("people", []):
        name = str(item["name"]).strip()
        people[name.lower()] = {
            "name": name,
            "role": str(item.get("role", "")),
            "can_decide": [str(d).lower() for d in item.get("can_decide", [])],
        }
    return people


def check_authority(
    speaker: str,
    domain: str,
    people: dict[str, dict[str, Any]],
) -> bool:
    """Return True iff speaker is allowed to decide changes for rule domain."""
    person = people.get(speaker.strip().lower())
    if not person:
        return False
    allowed = person["can_decide"]
    return "*" in allowed or domain.strip().lower() in allowed


class NoAuthorityError(Exception):
    """The named person cannot decide the proposal."""


class MissingReasonError(Exception):
    """A rejection requires a reason."""


def parse_chat_excerpt(chat: str, default_date: str) -> tuple[str, list[dict[str, str]]]:
    """Parse optional date header and HH.MM Speaker: text lines from a chat excerpt."""
    chat_date = default_date
    lines: list[dict[str, str]] = []

    for raw_line in chat.splitlines():
        stripped = raw_line.strip()
        if not stripped:
            continue
        m_line = _CHAT_LINE_RE.match(stripped)
        if m_line:
            lines.append(
                {
                    "time": m_line.group(1).strip(),
                    "speaker": m_line.group(2).strip(),
                    "text": m_line.group(3).strip(),
                }
            )
            continue
        if not lines:
            m_date = _HEADER_DATE_RE.search(stripped)
            if m_date:
                day = int(m_date.group(1))
                month = _MONTH_MAP.get(m_date.group(2).lower())
                year = int(m_date.group(3))
                if month and 1 <= day <= 31:
                    chat_date = f"{year:04d}-{month:02d}-{day:02d}"

    return chat_date, lines


def _compute_sentence_diff(old_text: str, new_text: str) -> dict[str, str]:
    """Return compact sentence-level from/to diff for an amended rule."""
    old_sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", old_text.strip()) if s.strip()]
    new_sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", new_text.strip()) if s.strip()]
    changed_old = [s for s in old_sents if s not in new_sents]
    changed_new = [s for s in new_sents if s not in old_sents]
    return {
        "from": " ".join(changed_old) if changed_old else old_text.strip(),
        "to": " ".join(changed_new) if changed_new else new_text.strip(),
    }


def _normalize_effective_date(raw_date: str | None, fallback_date: str) -> str:
    if raw_date and _ISO_DATE_RE.match(raw_date.strip()):
        return raw_date.strip()
    return fallback_date


def _normalize_time_key(raw_time: str, lines_by_time: dict[str, dict[str, str]]) -> str:
    """Match a model-returned timestamp (e.g. '2026-12-12 10:10' or '10.10') to parsed line time."""
    text = raw_time.strip()
    if text in lines_by_time:
        return text
    m = re.search(r"(\d{1,2})[.:](\d{2})", text)
    if m:
        hhmm_dot = f"{int(m.group(1)):02d}.{m.group(2)}"
        hhmm_colon = f"{int(m.group(1)):02d}:{m.group(2)}"
        for cand in (hhmm_dot, hhmm_colon, f"{m.group(1)}.{m.group(2)}"):
            if cand in lines_by_time:
                return cand
    return text


def _proposal_key(proposal: dict[str, Any]) -> tuple[str | None, ...]:
    return tuple(
        " ".join(value.split()) if isinstance(value, str) else value
        for value in (
            proposal.get("rule_id"),
            proposal.get("op"),
            proposal.get("new_status"),
            proposal.get("new_text"),
            proposal.get("effective_from"),
        )
    )


class ProposalStore:
    """Stores pending/approved/rejected proposals via StateStore."""

    def __init__(
        self,
        path: Path | None = None,
        *,
        state_store: StateStore | None = None,
        key: str = "proposals.json",
    ) -> None:
        if state_store is not None:
            self.state_store: StateStore = state_store
            self.key = key
        elif path is not None:
            self.state_store = FileStore(path.parent)
            self.key = path.name
        else:
            raise ValueError("Provide either path or state_store.")

    def load_all(self) -> list[dict[str, Any]]:
        content = self.state_store.get(self.key)
        if not content:
            return []
        data = json.loads(content)
        return list(data.get("proposals", []))

    def save_all(self, proposals: list[dict[str, Any]]) -> None:
        self.state_store.put(
            self.key,
            json.dumps({"proposals": proposals}, indent=2, ensure_ascii=False) + "\n",
        )

    def get(self, proposal_id: str) -> dict[str, Any] | None:
        for p in self.load_all():
            if p["id"] == proposal_id:
                return p
        return None

    def upsert(self, proposal: dict[str, Any]) -> None:
        all_p = self.load_all()
        for idx, existing in enumerate(all_p):
            if existing["id"] == proposal["id"]:
                all_p[idx] = proposal
                self.save_all(all_p)
                return
        all_p.append(proposal)
        self.save_all(all_p)

    def reset(self) -> None:
        self.state_store.delete(self.key)


class ProposalService:
    """Extracts, validates, approves, and rejects rule update proposals (SPEC section 6)."""

    def __init__(
        self,
        config: AppConfig,
        llm: ModelClient,
        rules_store: RulesStore,
        agent: BrainAgent,
        *,
        state_store: StateStore | None = None,
        proposal_store: ProposalStore | None = None,
        history_path: Path | None = None,
        history_key: str = "ask_history.jsonl",
    ) -> None:
        self.config = config
        self.llm = llm
        self.rules_store = rules_store
        self.agent = agent
        self.people = load_people_authority(config.data_dir / "people.yaml")
        resolved_state = state_store or (
            FileStore(history_path.parent)
            if history_path is not None
            else FileStore(config.state_dir)
        )
        self.state_store = resolved_state
        self.store = proposal_store or ProposalStore(state_store=resolved_state)
        self.history_key = history_path.name if history_path is not None else history_key

    def validate_extraction(
        self,
        raw_result: dict[str, Any],
        parsed_lines: list[dict[str, str]],
        chat_date: str,
        *,
        as_of: str | None = None,
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        """Code-side post-validation of authority, diff, effective_from, and completeness."""
        effective_as_of = as_of or self.config.today
        rules_by_id = {r["id"]: r for r in self.rules_store.get_rules(effective_as_of)}
        lines_by_time = {line["time"]: line for line in parsed_lines}
        now_iso = datetime.now(WIB).isoformat(timespec="seconds")

        valid_proposals: list[dict[str, Any]] = []
        ignored_by_time: dict[str, dict[str, Any]] = {}

        # First collect model's ignored classifications
        for item in raw_result.get("ignored") or []:
            t = _normalize_time_key(str(item.get("time", "")), lines_by_time)
            line = lines_by_time.get(t)
            reason = str(item.get("reason", "chatter")).strip()
            if reason not in IGNORED_REASONS:
                reason = "chatter"
            ignored_by_time[t] = {
                "time": t,
                "speaker": line["speaker"] if line else str(item.get("speaker", "")),
                "text": mask_phones_in_text(line["text"] if line else str(item.get("text", ""))),
                "reason": reason,
                "explanation": mask_phones_in_text(
                    str(item.get("explanation", "Tidak mengubah aturan."))
                ),
            }

        proposal_times: set[str] = set()
        existing = self.store.load_all()
        known = {
            _proposal_key(proposal): proposal
            for proposal in existing
            if proposal["status"] in {"pending", "approved"}
        }
        next_num = len(existing) + 1

        for cand in raw_result.get("proposals") or []:
            op = str(cand.get("op", "")).strip()
            rid = str(cand.get("rule_id", "")).strip().upper()
            ev_time = _normalize_time_key(str(cand.get("evidence_time", "")), lines_by_time)
            line = lines_by_time.get(ev_time)
            proposer = line["speaker"] if line else str(cand.get("proposer", "")).strip()
            quote = mask_phones_in_text(
                line["text"] if line else str(cand.get("evidence_quote", "")).strip()
            )
            eff_date = _normalize_effective_date(cand.get("effective_from"), chat_date)
            rationale = mask_phones_in_text(str(cand.get("rationale", "")).strip())

            rule = rules_by_id.get(rid)
            domain = rule["domain"] if rule else "general"
            authority_ok = check_authority(proposer, domain, self.people)

            if not authority_ok:
                ignored_by_time[ev_time] = {
                    "time": ev_time,
                    "speaker": proposer,
                    "text": quote,
                    "reason": "no_authority",
                    "explanation": (
                        f"{proposer} tidak berwenang mengubah aturan domain {domain}."
                    ),
                }
                continue

            if op in {"set_status", "amend", "retire"} and rule is None:
                ignored_by_time[ev_time] = {
                    "time": ev_time,
                    "speaker": proposer,
                    "text": quote,
                    "reason": "chatter",
                    "explanation": f"Aturan {rid} tidak ditemukan di daftar aturan.",
                }
                continue

            candidate_key = _proposal_key(
                {
                    "rule_id": rid,
                    "op": op,
                    "new_status": (
                        str(cand.get("new_status") or "").strip()
                        if op == "set_status"
                        else "retired" if op == "retire" else None
                    ),
                    "new_text": (
                        mask_phones_in_text(str(cand.get("new_text") or "").strip())
                        if op in {"amend", "add"}
                        else None
                    ),
                    "effective_from": eff_date,
                }
            )
            if candidate_key in known:
                proposal_times.add(ev_time)
                ignored_by_time.pop(ev_time, None)
                valid_proposals.append({**known[candidate_key], "already_known": True})
                continue

            new_status: str | None = None
            new_text: str | None = None
            diff: dict[str, str]

            if op == "set_status":
                new_status = str(cand.get("new_status") or "").strip()
                if new_status not in {"active", "on_hold", "retired"} or (
                    rule and new_status == rule["status"]
                ):
                    ignored_by_time[ev_time] = {
                        "time": ev_time,
                        "speaker": proposer,
                        "text": quote,
                        "reason": "already_covered",
                        "explanation": f"Status {rid} sudah {rule['status'] if rule else ''}.",
                    }
                    continue
                diff = {
                    "from": f"status: {rule['status']}",
                    "to": f"status: {new_status}",
                }
            elif op == "retire":
                new_status = "retired"
                if rule and rule["status"] == "retired":
                    ignored_by_time[ev_time] = {
                        "time": ev_time,
                        "speaker": proposer,
                        "text": quote,
                        "reason": "already_covered",
                        "explanation": f"Aturan {rid} sudah berstatus retired.",
                    }
                    continue
                diff = {"from": f"status: {rule['status']}", "to": "status: retired"}
            elif op == "amend":
                new_text = mask_phones_in_text(str(cand.get("new_text") or "").strip())
                curr_text = rule["text"].strip() if rule else ""
                if not new_text or new_text == curr_text:
                    ignored_by_time[ev_time] = {
                        "time": ev_time,
                        "speaker": proposer,
                        "text": quote,
                        "reason": "already_covered",
                        "explanation": "Isi aturan tidak berubah dari versi yang berlaku.",
                    }
                    continue
                diff = _compute_sentence_diff(curr_text, new_text)
            elif op == "add":
                new_text = mask_phones_in_text(str(cand.get("new_text") or "").strip())
                if not new_text:
                    continue
                diff = {"from": "(aturan baru)", "to": new_text}
            else:
                continue

            pid = f"p_{next_num:02d}"
            next_num += 1
            proposal_times.add(ev_time)
            ignored_by_time.pop(ev_time, None)
            proposal = {
                "id": pid,
                "status": "pending",
                "op": op,
                "rule_id": rid,
                "new_status": new_status,
                "new_text": new_text,
                "effective_from": eff_date,
                "proposer": proposer,
                "authority_ok": True,
                "evidence": {"time": ev_time, "quote": quote},
                "rationale": rationale,
                "created_at": now_iso,
                "decided_at": None,
                "decided_by": None,
                "reason": None,
                "diff": diff,
            }
            known[_proposal_key(proposal)] = proposal
            valid_proposals.append({**proposal, "already_known": False})

        # Ensure every parsed line not promoted to a proposal is accounted for in ignored
        ordered_ignored: list[dict[str, Any]] = []
        prev_was_chatter = False
        for line in parsed_lines:
            t = line["time"]
            if t in proposal_times:
                prev_was_chatter = False
                continue
            if t in ignored_by_time:
                entry = ignored_by_time[t]
                # A brief reply/thanks directly following ordinary chatter is still chatter,
                # whereas an acknowledgement following a proposal stays acknowledgement.
                if entry["reason"] == "acknowledgement" and prev_was_chatter:
                    entry = {**entry, "reason": "chatter"}
                ordered_ignored.append(entry)
                prev_was_chatter = entry["reason"] == "chatter"
            else:
                ordered_ignored.append(
                    {
                        "time": t,
                        "speaker": line["speaker"],
                        "text": mask_phones_in_text(line["text"]),
                        "reason": "chatter",
                        "explanation": "Tidak berisi keputusan perubahan aturan.",
                    }
                )
                prev_was_chatter = True

        return valid_proposals, ordered_ignored

    def extract(self, chat: str) -> dict[str, Any]:
        """Run one model call to classify chat lines, then post-validate and persist proposals."""
        chat_date, parsed_lines = parse_chat_excerpt(chat, self.config.today)
        if not parsed_lines:
            return {"proposals": [], "ignored": []}

        rules = self.rules_store.get_rules(self.config.today)
        rules_summary = "\n".join(
            f"{r['id']} [source: {r['source']} | domain: {r['domain']} | "
            f"status: {r['status']}]: {r['text']}"
            for r in rules
        )
        authority_summary = "\n".join(
            f"- {p['name']} (role={p['role']}): can_decide={p['can_decide']}"
            for p in self.people.values()
        )
        chat_block = "\n".join(
            f"{line['time']} {line['speaker']}: {line['text']}"
            for line in parsed_lines
        )

        messages = [
            {
                "role": "system",
                "content": (
                    f"{EXTRACTOR_SYSTEM_PROMPT}\n\n"
                    f"Tanggal chat: {chat_date}\n\n"
                    f"Tabel kewenangan:\n{authority_summary}\n\n"
                    f"Daftar aturan saat ini:\n{rules_summary}"
                ),
            },
            {
                "role": "user",
                "content": (
                    "Klasifikasikan setiap baris chat berikut ke dalam JSON `lines`:\n"
                    f"{chat_block}"
                ),
            },
        ]

        resp = self.llm.chat(
            messages,
            profile_id=self.config.default_profile,
            response_format={"type": "json_object"},
            temperature=0.0,
            max_completion_tokens=2500,
            reasoning_effort="medium",
        )

        raw_result: dict[str, Any] = {"proposals": [], "ignored": []}
        if resp.content:
            try:
                parsed_json = json.loads(resp.content)
                if "lines" in parsed_json and isinstance(parsed_json["lines"], list):
                    for item in parsed_json["lines"]:
                        if item.get("kind") == "proposal":
                            raw_result["proposals"].append(
                                {
                                    "op": item.get("op"),
                                    "rule_id": item.get("rule_id"),
                                    "new_status": item.get("new_status"),
                                    "new_text": item.get("new_text"),
                                    "effective_from": item.get("effective_from"),
                                    "proposer": item.get("proposer", ""),
                                    "evidence_time": item.get("time", ""),
                                    "evidence_quote": item.get("text", ""),
                                    "rationale": item.get("rationale") or "",
                                }
                            )
                        else:
                            raw_result["ignored"].append(
                                {
                                    "time": item.get("time", ""),
                                    "speaker": item.get("speaker", ""),
                                    "text": item.get("text", ""),
                                    "reason": item.get("reason") or "chatter",
                                    "explanation": item.get("explanation") or "",
                                }
                            )
                else:
                    raw_result = parsed_json
            except json.JSONDecodeError:
                raw_result = {"proposals": [], "ignored": []}

        proposals, ignored = self.validate_extraction(raw_result, parsed_lines, chat_date)
        existing = self.store.load_all()
        self.store.save_all(
            existing
            + [
                {k: v for k, v in proposal.items() if k != "already_known"}
                for proposal in proposals
                if not proposal["already_known"]
            ]
        )
        return {"proposals": proposals, "ignored": ignored}

    def list_proposals(self, status: str | None = None) -> list[dict[str, Any]]:
        all_p = self.store.load_all()
        for proposal in all_p:
            proposal.setdefault("reason", proposal.get("rejection_reason"))
        if status:
            want = status.strip().lower()
            return [p for p in all_p if p["status"] == want]
        return all_p

    def _check_decider(self, proposal: dict[str, Any], decided_by: str) -> str:
        if proposal["op"] == "add":
            domain = "*"
        else:
            rule = self.rules_store.get_rule(proposal["rule_id"], self.config.today)
            if rule is None:
                raise KeyError(f"Aturan {proposal['rule_id']} tidak ditemukan.")
            domain = rule["domain"]
        person = self.people.get(decided_by.strip().lower())
        if not check_authority(decided_by, domain, self.people):
            role = person["role"] if person else "tidak dikenal"
            raise NoAuthorityError(
                f"{decided_by.strip()} (peran: {role}) tidak berwenang untuk domain {domain}."
            )
        return person["name"]

    def _find_impacted_questions(self, rule_id: str) -> list[dict[str, Any]]:
        """Return questions citing rule_id from ask_history or fallback to gold sample sources."""
        rid = rule_id.strip().upper()
        gold = yaml.safe_load(
            (self.config.eval_dir / "gold.yaml").read_text(encoding="utf-8")
        ) or {}
        sample_by_text: dict[str, int] = {
            str(q["q"]).strip(): int(q["id"]) for q in gold.get("questions", [])
        }

        # Check latest recorded answers in StateStore ask_history.jsonl
        from_history: dict[str, dict[str, Any]] = {}
        history_text = self.state_store.get(self.history_key)
        if history_text:
            for line in history_text.splitlines():
                line = line.strip()
                if not line:
                    continue
                rec = json.loads(line)
                q_text = str(rec.get("question", "")).strip()
                ans = rec.get("answer") or {}
                if rid in (ans.get("sources") or []):
                    from_history[q_text] = {
                        "id": sample_by_text.get(q_text, 0),
                        "text": q_text,
                        "before": ans,
                    }

        if from_history:
            return sorted(from_history.values(), key=lambda x: (x["id"] == 0, x["id"], x["text"]))

        # Fallback: 21 sample questions whose gold sources include rule_id
        impacted: list[dict[str, Any]] = []
        for q in gold.get("questions", []):
            sources = set(q.get("sources") or []) | set(q.get("sources_allowed") or [])
            if rid in sources:
                impacted.append({"id": int(q["id"]), "text": str(q["q"]), "before": None})
        return impacted

    def approve(self, proposal_id: str, decided_by: str) -> dict[str, Any]:
        """Approve a pending proposal, append to overlay, and re-ask impacted questions."""
        proposal = self.store.get(proposal_id)
        if proposal is None:
            raise KeyError(f"Usulan {proposal_id} tidak ditemukan.")
        if proposal["status"] != "pending":
            raise ValueError(f"Usulan {proposal_id} sudah berstatus {proposal['status']}.")
        decider = self._check_decider(proposal, decided_by)
        decided_at = datetime.now(WIB).isoformat(timespec="seconds")
        audit = {"decided_by": decider, "decided_at": decided_at, "proposal_id": proposal_id}

        rid = proposal["rule_id"]
        op = proposal["op"]
        eff_date = proposal["effective_from"]
        reask_as_of = max(self.config.today, eff_date)

        # Snapshot pre-approval rules in MemoryStore so we touch zero disk for `before`
        pre_overlay_text = self.rules_store.raw_overlay_text()
        impacted = self._find_impacted_questions(rid)

        # Compute missing `before` answers against pre-approval rules
        if any(item["before"] is None for item in impacted):
            pre_mem = MemoryStore()
            if pre_overlay_text is not None:
                pre_mem.put("rules.overlay.yaml", pre_overlay_text)
            pre_store = RulesStore(self.rules_store.seed_path, state_store=pre_mem)
            pre_agent = BrainAgent(
                self.config,
                self.llm,
                pre_store,
                students=self.agent.students,
                teachers=self.agent.teachers,
                payments=self.agent.payments,
            )
            for item in impacted:
                if item["before"] is None:
                    b_resp = pre_agent.ask(item["text"], as_of=self.config.today)
                    item["before"] = b_resp.answer.model_dump(mode="json")

        # Apply the approved change to rules.overlay.yaml (seed rules.yaml is NEVER touched)
        if op == "set_status":
            self.rules_store.append_version(
                rid,
                effective_from=eff_date,
                status=str(proposal["new_status"]),
                **audit,
            )
        elif op == "retire":
            self.rules_store.append_version(
                rid, effective_from=eff_date, status="retired", **audit
            )
        elif op == "amend":
            self.rules_store.append_version(
                rid,
                effective_from=eff_date,
                status="active",
                text=str(proposal["new_text"]),
                **audit,
            )
        elif op == "add":
            self.rules_store.add_rule(
                rid,
                source=f"Keputusan {proposal['proposer']}",
                domain="general",
                effective_from=eff_date,
                text=str(proposal["new_text"]),
                **audit,
            )

        proposal["status"] = "approved"
        proposal["decided_at"] = decided_at
        proposal["decided_by"] = decider
        self.store.upsert(proposal)

        # Re-ask every impacted question against the updated rules
        reasked: list[dict[str, Any]] = []
        changed_ids: list[int] = []
        for item in impacted:
            a_resp = self.agent.ask(item["text"], as_of=reask_as_of)
            after_ans = a_resp.answer.model_dump(mode="json")
            before_ans = item["before"]
            did_change = answer_changed(before_ans, after_ans)
            if did_change and item["id"]:
                changed_ids.append(item["id"])
            reasked.append(
                {
                    "question": {"id": item["id"], "text": item["text"]},
                    "before": before_ans,
                    "after": after_ans,
                    "changed": did_change,
                }
            )

        return {
            "proposal": proposal,
            "rules_changed": [rid],
            "impact": {
                "reasked": reasked,
                "changed_ids": changed_ids,
            },
        }

    def reject(
        self,
        proposal_id: str,
        decided_by: str,
        reason: str | None = None,
    ) -> dict[str, Any]:
        """Reject a pending proposal without modifying rules."""
        proposal = self.store.get(proposal_id)
        if proposal is None:
            raise KeyError(f"Usulan {proposal_id} tidak ditemukan.")
        if proposal["status"] != "pending":
            raise ValueError(f"Usulan {proposal_id} sudah berstatus {proposal['status']}.")
        decider = self._check_decider(proposal, decided_by)
        if not reason or not reason.strip():
            raise MissingReasonError("Alasan penolakan wajib diisi.")

        proposal["status"] = "rejected"
        proposal["decided_at"] = datetime.now(WIB).isoformat(timespec="seconds")
        proposal["decided_by"] = decider
        proposal["reason"] = mask_phones_in_text(reason.strip())
        proposal["rejection_reason"] = proposal["reason"]
        self.store.upsert(proposal)
        return {"proposal": proposal}
