"""Agent loop and structured tool execution (SPEC 3.6)."""

from __future__ import annotations

import json
from typing import Any

from pydantic import ValidationError

from brain.config import AppConfig
from brain.llm import ModelClient, ToolUseFailedError
from brain.matchers import find_students
from brain.payments import clean_payments, find_payments
from brain.privacy import mask_phones_in_obj
from brain.rules import RulesStore
from brain.schemas import Answer, AskResponse, TraceStep, UsageStats
from brain.students import Teacher, clean_students, load_teachers

MAX_TOOL_ROUNDS = 4

SYSTEM_PROMPT = (
    "Kamu adalah asisten internal perusahaan. Jawab pertanyaan tim dalam bahasa Indonesia "
    "yang ringkas (maksimal 3 kalimat pendek di field `answer`).\n\n"
    "Aturan menjawab:\n"
    "1. Dasar jawaban HANYA aturan aktif pada daftar aturan di bawah dan hasil tool. "
    "Gunakan istilah yang dekat dengan teks aturan bila memungkinkan. Jangan mengarang "
    "kebijakan, angka, atau harga. Jangan menyimpulkan daftar harga dari nominal transaksi "
    "pembayaran.\n"
    "2. Selalu akhiri dengan memanggil tool `answer`. Jangan balas dengan teks biasa tanpa "
    "memanggil `answer`.\n"
    "3. Gunakan `find_students` HANYA untuk pertanyaan tentang data murid, guru, status "
    "(`aktif`=`active`, `cuti`=`paused`, `berhenti`/`stop`=`stopped`), sisa sesi, atau nomor HP "
    "(jangan panggil tool data untuk pertanyaan kebijakan umum). Gunakan `find_payments` untuk "
    "pertanyaan pembayaran; jika pertanyaan menyebut nama murid dan pembayaran, cek juga "
    "`find_students` agar semua kandidat murid terlihat, dan sebutkan ringkasan transaksi "
    "utama (nama pengirim, tanggal, nominal) di teks `answer`.\n"
    "4. Semantik `status`:\n"
    "   - `answered`: dijawab jelas oleh aturan aktif atau data yang tidak ambigu. SEBELUM "
    "memilih `answered`, periksa SELURUH daftar aturan aktif untuk memastikan tidak ada aturan "
    "aktif lain pada topik yang sama yang memberi syarat atau jawaban berbeda. WAJIB isi "
    "`verdict` dengan \"yes\" atau \"no\" untuk setiap pertanyaan ya/tidak (misal 'boleh?', "
    "'perlu?', 'cukup?', 'sudah ... belum?') saat status `answered`; isi \"none\" untuk "
    "pertanyaan non-ya/tidak.\n"
    "   - `unknown`: tidak ada aturan aktif atau data yang mencakupnya, ATAU pencarian nama "
    "menghasilkan `no_match: true`. Isi `verdict: \"none\"`. Jika ada `near` di `name_match`, "
    "sebutkan nama mirip tersebut sebagai kemungkinan di `answer` dan `candidates` (sertakan "
    "ID-nya di `sources`), jangan langsung menjawab seolah itu orang yang sama.\n"
    "   - `conflict`: dua atau lebih aturan yang sama-sama AKTIF (tidak bertanda `TIDAK "
    "BERLAKU`) memberi jawaban atau syarat yang saling bertentangan untuk kasus yang "
    "ditanyakan. JANGAN memilih salah satu (jangan memenangkan SOP atas catatan rapat, dan "
    "jangan memenangkan tanggal lebih baru atas aturan lama yang masih aktif!). WAJIB set "
    "`status: \"conflict\"`, `verdict: \"none\"`, cantumkan semua ID aturan yang bertentangan "
    "di `sources`, dan isi `positions` untuk tiap aturan. Aturan bertanda `[TIDAK BERLAKU: "
    "...]` (digantikan/on_hold/retired) tidak berlaku sehingga BUKAN konflik; boleh disebut "
    "hanya di `notes`.\n"
    "   - `ambiguous`: data cocok ke lebih dari satu orang (`ambiguous: true`) atau pembayaran "
    "berstatus `match: \"ambiguous\"`. Jangan memilih salah satu diam-diam. Isi "
    "`verdict: \"none\"`, sebutkan ringkasan pembeda tiap kandidat (termasuk angka/status/nama "
    "pengirimnya) di teks `answer`, daftar semua kandidat di `candidates`, dan cantumkan ID "
    "murid serta pembayaran terkait di `sources`.\n"
    "5. Jika aturan aktif punya tanda `[PERUBAHAN MENDATANG mulai YYYY-MM-DD: ...]`, jawab "
    "sesuai aturan yang berlaku pada `as_of` dan sebutkan perubahan mendatang beserta "
    "tanggalnya di `answer` atau `notes`.\n"
    "6. Field `sources` HANYA berisi ID yang benar-benar mendukung jawaban (`K..`, `M..`, "
    "`P..`); jangan pernah mencantumkan aturan yang tidak relevan. Untuk pertanyaan daftar atau "
    "hitungan murid, cantumkan SEMUA ID murid yang mendukung dan tidak ada ID lain. Untuk "
    "`unknown` tanpa kandidat mirip, `sources` kosong `[]`.\n"
    "7. Privasi: saat memanggil `find_students(phone=...)` kirim nomor asli dari pertanyaan, "
    "tetapi JANGAN pernah menulis nomor HP lengkap di teks `answer` atau `notes` (gunakan "
    "nomor tersamar dari hasil tool)."
)


TOOL_DEFINITIONS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "find_students",
            "description": (
                "Lookup and filter students. Normalises phone formats, teacher aliases, "
                "and status spellings. Returns masked phones only."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Student name or partial name to match.",
                    },
                    "phone": {
                        "type": "string",
                        "description": (
                            "Exact phone number from the question (do not mask before calling)."
                        ),
                    },
                    "teacher": {
                        "type": "string",
                        "description": "Teacher name or alias.",
                    },
                    "status": {
                        "type": "string",
                        "enum": ["active", "paused", "stopped"],
                        "description": (
                            "Canonical status filter: aktif->active, cuti->paused, "
                            "berhenti/stop->stopped."
                        ),
                    },
                    "sessions_left": {
                        "type": "integer",
                        "description": "Remaining session count filter.",
                    },
                    "sessions_op": {
                        "type": "string",
                        "enum": ["eq", "lt", "gt"],
                        "description": "Comparison operator for sessions_left (default eq).",
                    },
                },
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "find_payments",
            "description": (
                "Lookup payments by student name, student ID, payer name, or month (YYYY-MM). "
                "Returns match confidence class (confident|weak|ambiguous|none) and candidates."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "student_name": {"type": "string"},
                    "student_id": {"type": "string"},
                    "payer": {"type": "string"},
                    "month": {
                        "type": "string",
                        "description": "Month prefix such as YYYY-MM or MM.",
                    },
                },
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "answer",
            "description": "Submit the final structured Answer and finish.",
            "parameters": {
                "type": "object",
                "properties": {
                    "status": {
                        "type": "string",
                        "enum": ["answered", "unknown", "conflict", "ambiguous"],
                    },
                    "verdict": {
                        "type": "string",
                        "enum": ["yes", "no", "none"],
                        "description": (
                            "Required: 'yes' or 'no' for yes/no questions when status='answered' "
                            "(use 'yes' for Ya/Boleh/Sudah, 'no' for Tidak/Jangan/Tidak perlu); "
                            "'none' only for non-yes/no questions or non-answered statuses."
                        ),
                    },
                    "answer": {
                        "type": "string",
                        "description": "Indonesian answer, at most 3 short sentences.",
                    },
                    "sources": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "Exact supporting IDs (K.., M.., P..).",
                    },
                    "candidates": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "id": {"type": "string"},
                                "label": {"type": "string"},
                                "detail": {"type": "string"},
                            },
                            "required": ["id", "label"],
                        },
                    },
                    "positions": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "source": {"type": "string"},
                                "says": {"type": "string"},
                            },
                            "required": ["source", "says"],
                        },
                    },
                    "notes": {
                        "type": "string",
                        "description": "Optional short caveat; omit if none.",
                    },
                },
                "required": ["status", "verdict", "answer", "sources"],
            },
        },
    },
]


def _summarize_students_result(result: dict[str, Any]) -> str:
    nm = result.get("name_match")
    if nm:
        if nm["no_match"]:
            near_str = ", ".join(f"{n['id']} {n['name']}" for n in nm["near"]) or "tidak ada"
            return f"no_match; near: {near_str}"
        if nm["ambiguous"]:
            ids = ", ".join(m["id"] for m in nm["matches"])
            return f"{len(nm['matches'])} kandidat ({ids}); ambiguous=true"
    count = result["count"]
    extra = f" ({result['teacher_resolved']})" if result.get("teacher_resolved") else ""
    ids = ", ".join(s["id"] for s in result["students"][:8])
    suffix = f": {ids}" if ids else ""
    return f"{count} murid{extra}{suffix}"


def _summarize_payments_result(result: dict[str, Any]) -> str:
    payments = result["payments"]
    if not payments:
        return "0 pembayaran"
    parts = []
    for p in payments[:5]:
        cids = ", ".join(c["student_id"] for c in p["candidates"])
        parts.append(f"{p['id']} {p['match']} ({cids or 'none'})")
    return "; ".join(parts)


class BrainAgent:
    """Runs the tool-calling loop over rules, students, and payments."""

    def __init__(
        self,
        config: AppConfig,
        llm: ModelClient,
        rules_store: RulesStore,
        *,
        students: list[dict[str, Any]] | None = None,
        teachers: list[Teacher] | None = None,
        payments: list[dict[str, Any]] | None = None,
    ) -> None:
        self.config = config
        self.llm = llm
        self.rules_store = rules_store
        self.teachers = teachers if teachers is not None else load_teachers(
            config.data_dir / "teachers.yaml"
        )
        self.students = students if students is not None else clean_students(
            config.raw_dir / "students.csv",
            config.data_dir / "teachers.yaml",
        )
        self.payments = payments if payments is not None else clean_payments(
            config.raw_dir / "payments.csv",
            self.students,
        )

    def _run_data_tool(self, name: str, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        if name == "find_students":
            res = find_students(
                self.students,
                self.teachers,
                name=args.get("name"),
                phone=args.get("phone"),
                teacher=args.get("teacher"),
                status=args.get("status"),
                sessions_left=args.get("sessions_left"),
                sessions_op=args.get("sessions_op") or "eq",
            )
            return res, _summarize_students_result(res)
        if name == "find_payments":
            res = find_payments(
                self.payments,
                self.students,
                student_name=args.get("student_name"),
                student_id=args.get("student_id"),
                payer=args.get("payer"),
                month=args.get("month"),
            )
            return res, _summarize_payments_result(res)
        return {"error": f"Unknown tool: {name}"}, f"error: unknown tool {name}"

    def _build_messages(self, question: str, as_of: str) -> list[dict[str, Any]]:
        rules_block = self.rules_store.format_for_prompt(as_of)
        system_content = (
            f"{SYSTEM_PROMPT}\n\n"
            f"Tanggal acuan (as_of): {as_of}\n"
            f"Daftar aturan perusahaan:\n{rules_block}"
        )
        return [
            {"role": "system", "content": system_content},
            {"role": "user", "content": question.strip()},
        ]

    def ask(
        self,
        question: str,
        *,
        as_of: str | None = None,
        profile_id: str | None = None,
        max_wait_s: float | None = None,
    ) -> AskResponse:
        effective_as_of = as_of or self.config.today
        profile = self.config.get_profile(profile_id)
        messages = self._build_messages(question, effective_as_of)

        trace: list[TraceStep] = []
        total_in = 0
        total_out = 0
        total_latency = 0
        calls = 0
        repair_used = False
        plain_reminder_used = False

        # Allow up to MAX_TOOL_ROUNDS data/answer steps plus 1 repair/reminder if needed.
        max_iterations = MAX_TOOL_ROUNDS + 2
        for round_idx in range(max_iterations):
            force_answer = round_idx >= MAX_TOOL_ROUNDS
            tool_choice: str | dict[str, Any] = (
                {"type": "function", "function": {"name": "answer"}} if force_answer else "auto"
            )

            try:
                resp = self.llm.chat(
                    messages,
                    profile_id=profile.id,
                    tools=TOOL_DEFINITIONS,
                    tool_choice=tool_choice,
                    max_wait_s=max_wait_s,
                )
            except ToolUseFailedError:
                # Fallback once to plain JSON mode without tools so malformed Groq tool syntax
                # cannot crash a request or eval run.
                json_msgs = [
                    *messages,
                    {
                        "role": "user",
                        "content": (
                            "Kembalikan HANYA JSON valid dengan field: status, verdict "
                            "('yes'|'no'|'none'), answer, sources, candidates, positions, notes."
                        ),
                    },
                ]
                fb_resp = self.llm.chat(
                    json_msgs,
                    profile_id=profile.id,
                    response_format={"type": "json_object"},
                    max_wait_s=max_wait_s,
                )
                calls += 1
                total_in += fb_resp.tokens_in
                total_out += fb_resp.tokens_out
                total_latency += fb_resp.latency_ms
                if fb_resp.content:
                    try:
                        parsed = json.loads(fb_resp.content)
                        validated = Answer.model_validate(parsed)
                        return AskResponse(
                            answer=validated,
                            trace=trace,
                            usage=UsageStats(
                                profile=profile.id,
                                model=fb_resp.model,
                                calls=calls,
                                tokens_in=total_in,
                                tokens_out=total_out,
                                latency_ms=total_latency,
                            ),
                            as_of=effective_as_of,
                        )
                    except (json.JSONDecodeError, ValidationError):
                        pass
                break
            calls += 1
            total_in += resp.tokens_in
            total_out += resp.tokens_out
            total_latency += resp.latency_ms

            if not resp.tool_calls:
                if not plain_reminder_used:
                    plain_reminder_used = True
                    messages.append({"role": "assistant", "content": resp.content or ""})
                    messages.append(
                        {
                            "role": "user",
                            "content": (
                                "Tolong panggil tool `answer` dengan skema JSON yang valid "
                                "(atau panggil tool data dulu jika perlu)."
                            ),
                        }
                    )
                    continue
                break

            # Append assistant message with tool_calls for valid OpenAI conversation state.
            assistant_msg: dict[str, Any] = {
                "role": "assistant",
                "content": resp.content,
                "tool_calls": [
                    {
                        "id": tc.id,
                        "type": "function",
                        "function": {"name": tc.name, "arguments": tc.raw_arguments},
                    }
                    for tc in resp.tool_calls
                ],
            }
            messages.append(assistant_msg)

            answer_calls = [tc for tc in resp.tool_calls if tc.name == "answer"]
            data_calls = [tc for tc in resp.tool_calls if tc.name != "answer"]

            # Execute any data tools first
            for tc in data_calls:
                tool_result, summary = self._run_data_tool(tc.name, tc.arguments)
                safe_args = mask_phones_in_obj(tc.arguments)
                trace.append(
                    TraceStep(
                        tool=tc.name,
                        args=safe_args,
                        result_summary=summary,
                    )
                )
                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc.id,
                        "name": tc.name,
                        "content": json.dumps(tool_result, ensure_ascii=False),
                    }
                )

            if answer_calls:
                tc = answer_calls[0]
                try:
                    validated = Answer.model_validate(tc.arguments)
                    return AskResponse(
                        answer=validated,
                        trace=trace,
                        usage=UsageStats(
                            profile=profile.id,
                            model=resp.model,
                            calls=calls,
                            tokens_in=total_in,
                            tokens_out=total_out,
                            latency_ms=total_latency,
                        ),
                        as_of=effective_as_of,
                    )
                except ValidationError as exc:
                    if not repair_used:
                        repair_used = True
                        error_msgs = [
                            f"{'.'.join(str(x) for x in e.get('loc', ()))}: {e.get('msg', '')}"
                            for e in exc.errors(include_url=False)
                        ]
                        messages.append(
                            {
                                "role": "tool",
                                "tool_call_id": tc.id,
                                "name": "answer",
                                "content": json.dumps(
                                    {"error": "validation_failed", "details": error_msgs},
                                    ensure_ascii=False,
                                ),
                            }
                        )
                        messages.append(
                            {
                                "role": "user",
                                "content": (
                                    "Parameter tool `answer` tidak valid. Perbaiki sesuai error "
                                    "validasi di atas dan panggil tool `answer` lagi."
                                ),
                            }
                        )
                        continue
                    break

        # Fallback per SPEC 2 on second failure or exhausted loop
        fallback = Answer(
            status="unknown",
            verdict=None,
            answer="Maaf, keluaran model tidak valid sehingga pertanyaan belum dapat dijawab.",
            sources=[],
            candidates=[],
            positions=[],
            notes="model output invalid",
        )
        return AskResponse(
            answer=fallback,
            trace=trace,
            usage=UsageStats(
                profile=profile.id,
                model=profile.model,
                calls=calls,
                tokens_in=total_in,
                tokens_out=total_out,
                latency_ms=total_latency,
            ),
            as_of=effective_as_of,
        )
