# Brief: AGY-BE (backend, retrieval, models, eval, update flow)

You are the backend engineer for "Company Brain Mini", a take-home for Musti Musik's AI Engineer role. The founder will ask the author to explain this code and change one part live, so the code must be small, readable and boring. Quality bar: it should make a reviewer say "this is how it should have been built".

## Read first, in this order
1. `AGENTS.md` (rules, ownership, commits) and `SPEC.md` (the contract, every section).
2. `eval/gold.yaml` (what correct means) and `data/` (rules, raw data, teachers, people). Read only; you must not edit them.
3. `docs/fixtures/*.json` (exact shapes the web app already uses; your API must match them).
4. Skills, only these three, read when you start: `C:/Users/HP Victus/Documents/agenthub-optimization/agenthub/skills/be-lead/SKILL.md`, `.../be-python/SKILL.md`, `.../be-ai/SKILL.md`.

## Target (files you own)
`server/**`, `tests/**`, `eval/*.py`, `eval/variants.yaml`, `eval/runs/**`, `eval/results.json`, `pyproject.toml`, `uv.lock`, `server/HANDOFF.md`. Everything else is read-only. Contract problem? Make the smallest reasonable assumption, write it under "Assumptions" in `server/HANDOFF.md`, continue.

## Stack (decided, do not re-litigate)
Python 3.12, `uv`, FastAPI + uvicorn, pydantic v2, pyyaml, rapidfuzz, httpx (call the Groq OpenAI-compatible endpoint directly; no heavy agent framework), typer for the `brain` CLI, pytest, ruff. No database: 22 students and 5 payments live in memory, state lives in `data/state/*` files. Layout suggestion: `server/brain/{config,data,rules,llm,agent,proposals,evalkit,api,cli}.py|packages`. Windows 11 host: no bash-only scripts, use `pathlib`.

## Change (build in this order; each bullet is one or two commits)
1. Scaffold: `pyproject.toml`, package, `brain` entry point, `GET /api/health`, pytest and ruff green.
2. Student cleaner (SPEC 3.2). Test: output equals `docs/fixtures/students.clean.internal.json` field by field.
3. Matchers (3.3): name, phone, teacher alias. Tests: `Cherry` (2 matches, ambiguous), `Budi Santoso` (2), `Dimas Prakoso` (no match, near M05), `0812-0000-0109` and `62-812-0000-0109` (M09), all five Rina spellings, `Joshua Lim`.
4. Payments (3.4). Test: classes and candidate sets equal `docs/fixtures/payments.clean.json` (not exact scores).
5. Rules store (3.5): seed + overlay, versions, `as_of`, supersedes annotation, on_hold. Tests for each.
6. Model client: reads `models.yaml`, profiles, `reasoning_effort`, key fallback on 429, honour `retry-after`, token accounting from `usage`, never logs keys. Tests with a fake transport. Check Groq docs (console.groq.com/docs) for tool-calling quirks of `openai/gpt-oss-*` and `qwen/qwen3.8-27b` (reasoning parameters, `tool_use_failed` retries).
7. Agent loop and tools (3.6) with the `answer` tool as the only way to finish; prompt is generic (no company fact, no gold text); validation with one repair retry. Live smoke: 3 questions on `strong`, print tokens.
8. API routes in SPEC section 5 with the exact shapes of `docs/fixtures/` (`ask.json`, `rules.json`, `students.clean.json` served with masked phones, `payments.clean.json`, `config.json`, `health.json`, `samples.json`). Mask phones in every log line and response (K19).
9. Grader from the top of `eval/gold.yaml` plus tests on hand-made right and wrong answers.
10. Eval runner (SPEC 7): resumable jsonl, `results.json`, table, cost. Add `--only 4,6,17` so you can tune on a subset without burning tokens.
11. Proposal extractor (6.1) with code-side validation of authority, diff and effective date. Test: for the 12 Des chat it yields exactly the two expected proposals and the seven ignored lines of `gold.yaml` `proposals`.
12. Approve and reject (6.2): overlay append, impact re-ask of cited questions, `changed` rule, `POST /state/reset`. `brain eval --after-approval` checks `changed == [4, 6]`.
13. `brain serve`: API plus static `web/dist` if present, CORS for `http://localhost:5173`.
14. `server/HANDOFF.md`: how to run, API notes, known limits, measured tokens per question, Assumptions.

## Do not overfit
You may tune prompts and tool descriptions, but only generically. Forbidden: question-specific branches, quoting gold answers or K-text in prompts, special-casing names like Cherry in the agent. Write `eval/variants.yaml` with at least 10 paraphrases and new entity combinations (different teacher, other duplicate names, another phone format, a rule question phrased differently) with expected status and sources, and tune on those first. Report 21-question accuracy and variants accuracy separately.

## Budget constraints (observed, free tier)
Groq free: 8000 tokens per minute per model per key, 1000 requests per day, two keys in `.env` (`GROQ_API_KEY`, `GROQ_API_KEY_FALLBACK`). Keep one question around 3k prompt tokens per LLM call and at most about 2 calls on average. A full run of 21 questions is roughly 60k tokens, so avoid reruns: use `--only`, cache by (profile, question, run) and resume. If a daily cap stops you, stop and say so in the final report; do not fake results.

## Acceptance (observable)
- `uv run ruff check .` and `uv run pytest -q` pass (no network).
- `uv run brain ask "Berapa murid aktif Kak Rina sekarang?"` prints a valid Answer with sources `M01 M04 M09 M12 M19 M21`.
- `curl localhost:8000/api/ask` for questions 6, 17, 18, 21 returns `conflict`, `ambiguous`, `ambiguous`, `unknown`/`ambiguous` with the right sources.
- `uv run brain eval --profiles strong,alt --runs 3` writes `eval/results.json` in the SPEC shape; `uv run brain table` prints the table with cost per 1,000 questions.
- `.env` is untouched and uncommitted; grep the repo for the key prefix before every commit.

## Rules
Commit small (50 to 450 lines, one behaviour), format and gates in `AGENTS.md`, stage only your paths with a pathspec. No em-dashes. Do not edit `data/`, `eval/gold.yaml`, `models.yaml`, `SPEC.md`, `web/`. Do not read or print `.env` contents beyond loading it with python-dotenv-style code.

## Return (final message, also in `server/HANDOFF.md`)
Changed files, commit list, checks run with results, measured accuracy per profile (21 and variants), tokens per question, assumptions, risks, one next action.
