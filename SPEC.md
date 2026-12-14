# SPEC: Company Brain Mini

Contract between the orchestrator, AGY-BE (`server/`, `eval/*.py`, `tests/`) and AGY-FE (`web/`). Change it only through the orchestrator.
Language: code and docs in English; everything the user reads in the UI and in model answers is Indonesian.

## 1. What it is

One question in, one structured answer out. The answer cites its sources (K-number, M-number or P-number), says `unknown` when no rule or row covers it, says `conflict` when two rules disagree, and lists candidates when the data is ambiguous. Rules and data live in files; models are named in one config file; rule changes arrive as proposals and apply only after a human approves.

```mermaid
flowchart LR
  Q["question + as_of"] --> A["agent loop (any model from models.yaml)"]
  A -->|tools| D["data layer: clean + match students, payments"]
  A -->|reads| R["rules store: seed + approved overlay, versioned, as_of"]
  A --> V["validate Answer schema (repair once)"]
  V --> OUT["Answer JSON"]
  C["chat excerpt"] --> X["proposal extractor"] --> P[("proposals: pending")]
  P --> H{"human approves"}
  H -->|yes| O["rules overlay written"] --> RE["re-ask impacted questions, diff before/after"]
  H -->|no| Z["rejected, nothing changes"]
```

## 2. Answer schema (the one shape every model must return)

```json
{
  "status": "answered | unknown | conflict | ambiguous",
  "verdict": "yes | no | null",
  "answer": "Indonesian, at most 3 short sentences",
  "sources": ["K06", "M17", "P01"],
  "candidates": [{ "id": "M03", "label": "Budi Santoso (berhenti, Rina Susanti)", "detail": "sisa sesi 0" }],
  "positions": [{ "source": "K08", "says": "..." }, { "source": "K09", "says": "..." }],
  "notes": "string or null"
}
```

| Field | Rule |
|---|---|
| `status` | `answered`: a rule or data row answers it. `unknown`: nothing in rules or data covers it; say so, never guess. `conflict`: two active rules in force give different answers; name both. `ambiguous`: the data matches several people or rows; list them. |
| `verdict` | `yes` or `no` only for yes/no questions with status `answered`. Otherwise `null`. |
| `sources` | Exactly the ids that support the answer. Rules `K01..K20`, students `M01..M22`, payments `P01..P05`. For list questions (who is active with 0 sessions) every supporting M-id is listed and no other. |
| `candidates` | Required when `status = ambiguous`, optional context otherwise. Never pick one silently. |
| `positions` | Required when `status = conflict`: one entry per conflicting rule, quoting what it says. |
| `notes` | Short caveats: alias assumption, date format guess, a change coming on a date. |

Validation is server side (pydantic). Invalid output gets one repair retry with the validation error; a second failure returns `status: unknown` with `notes: "model output invalid"` and is counted as a failure in eval.

## 3. Retrieval

### 3.1 Principle
The model never sees a raw table. Code cleans and matches the data first; the model calls narrow tools and reasons over small structured results. This is what makes counts, phone lookups and name matches exact, and it also keeps K19 (full phone numbers never in logs) enforceable in one place.

### 3.2 Student cleaning (`data/raw/students.csv`)

Output record (full example set: `docs/fixtures/students.clean.json`, a contract test must reproduce it):

```json
{ "id": "M02", "name": "Bagas Nugroho", "phone": "081200000102", "phone_masked": "0812****0102",
  "teacher_id": "T-YOSUA", "teacher": "Kak Yosua", "status": "active", "sessions_left": 2,
  "join": "2026-09-03", "raw": { "name": "Bagas Nugroho", "phone": "+62 812-0000-0102", "teacher": "Yosua", "status": "Aktif", "join": "03/09/2026" },
  "flags": ["date_ambiguous_dmy"] }
```

| Field | Normalisation |
|---|---|
| phone | keep digits; leading `62` becomes `0`; result is `08...`. Compare phones only in this form. |
| teacher | lowercase, drop `kak` and dots, look up `data/teachers.yaml` aliases. Unknown alias keeps the raw value and adds flag `teacher_unknown`. |
| status | `aktif` any case → `active`; `cuti` → `paused`; `berhenti`, `stop` → `stopped`. |
| join | `YYYY-MM-DD` as is; `DD-MM-YYYY` and `DD/MM/YYYY` (day first, matching `15-11-2026`). A day and month both ≤ 12 adds flag `date_ambiguous_dmy`. |
| flags | `single_word_name` (breaks K02), `duplicate_name` (same normalised name on 2+ rows), `phone_length_unusual` (not 12 digits like all others), `date_ambiguous_dmy`, `teacher_unknown`. |

The raw values are always kept next to the clean ones so the UI and the model can show where a value came from.

### 3.3 Name matching
Normalise: lowercase, trim, drop honorifics, collapse spaces. Score every student, return candidates sorted by score:

| Case | Score |
|---|---|
| normalised names equal | 1.0 |
| all query tokens are a whole token of the name (`cherry` → `cherry wijaya`) | 0.9 |
| fuzzy (rapidfuzz `token_set_ratio` / `WRatio`) | ratio / 100, capped at 0.85 |

A candidate is a **match** at score ≥ 0.85, **near** between 0.6 and 0.85. The result carries `ambiguous: true` when two or more matches exist, and `no_match: true` with a `near` list when none reach 0.85 (`Dimas Prakoso` → near: `Dimas Pratama`). The tool never decides which of several people is meant.

### 3.4 Payment matching (`data/raw/payments.csv`)
Clean: date to ISO, amount `"1.200.000"` to integer, payer and note normalised, id `P01..P05` by row order. Match each payment to students with signals: note token equals a student's name or name token, payer name equals or shares a token with a student's name, payer surname equals a student's surname (parents pay for children; weak signal), payer initial (`Oscar W` → `Oscar Wibowo`). Output per payment: `candidates[{student_id, score, reasons[]}]` and `match` in:

| match | when |
|---|---|
| `confident` | one candidate ≥ 0.8 and no other ≥ 0.5 |
| `weak` | one candidate between 0.5 and 0.8 |
| `ambiguous` | two or more candidates ≥ 0.5 within 0.15 of each other |
| `none` | nothing ≥ 0.5 |

Expected classes (`docs/fixtures/payments.clean.json`, tests compare class and candidate set, not exact scores): P01 `ambiguous` (M21, M08), P02 `confident` (M18), P03 `weak` (M02), P04 `confident` (M12), P05 `confident` (M22). A payment is never auto-assigned beyond what its match class supports, and amount is never used to infer a price.

### 3.5 Rules store
`data/rules.yaml` is the seed (read only). Approved changes append versions in `data/state/rules.overlay.yaml` (gitignored, created on first approval; deleting it resets the demo). At runtime: `effective(rule, as_of)` = the latest version with `effective_from <= as_of`. A rule whose effective version is `on_hold` or `retired`, or whose id is in another active rule's `supersedes`, is shown to the model with that annotation and may not be used as the basis of an answer; it may be mentioned as context.

All active rules are put into the model context at question time in a compact form, one line each: `K06|SOP Trial|2026-11-29|<text>` plus an annotation like `[superseded by K06]` or `[on_hold since 2026-12-12]`. 20 rules ≈ 1.5k tokens, so no vector search: conflicts only show up when the model sees both rules together. When the corpus grows past about 80 rules, add a retriever behind the same interface.

The system prompt is generic (output contract, status semantics, "ground every claim in a source", "never guess a price", "never choose between ambiguous people"). It contains no company fact.

### 3.6 Agent loop and tools
Models are called through the OpenAI-compatible chat API with native tool calling. Tools:

| Tool | Purpose | Returns |
|---|---|---|
| `find_students(name?, phone?, teacher?, status?, sessions_left?, sessions_op?)` | lookup and filter; `status` is `active|paused|stopped`; teacher accepts any alias; `sessions_op` is `eq|lt|gt` | `{count, students[{id,name,teacher,status,sessions_left,join}], name_match?{matches,near,ambiguous,no_match}}`; phone is returned masked |
| `find_payments(student_name?, student_id?, payer?, month?)` | payments by month or by the student they may belong to | `{payments[{id,date,payer,amount,note,match,candidates[]}]}` |
| `answer(...)` | final answer, parameters are the Answer schema | ends the loop |

Rules for the loop: at most 4 tool rounds; every question ends with an `answer` call; a model that writes plain text instead gets one reminder to call `answer`. Tool results are compact JSON with short keys; do not return the whole table. Keep one question under about 3k prompt tokens per LLM call.

### 3.7 Models and keys (free tier)
`models.yaml` names the models; code reads it, never hard-codes a model id. Provider is Groq free tier: observed limit 8000 tokens per minute per model per key and 1000 requests per day. Read `x-ratelimit-remaining-tokens` and `retry-after`; on 429 or a daily cap switch to `GROQ_API_KEY_FALLBACK`, then back off. Both keys exhausted: stop and report, never silently degrade. gpt-oss models need `reasoning_effort` low (set in `models.yaml`) so reasoning tokens do not eat the budget. Log tokens in and out per question and per profile.

## 4. Privacy (K19, K18)
- Full phone numbers never reach logs, traces or API responses. The model may receive them only inside the question text the user typed. Everything else is masked `0812****0109`.
- Prompts and data go only to the configured model provider.
- No tool sends a message to a customer. Draft-only if message text ever appears.

## 5. HTTP API (`/api`, JSON, CORS enabled for the dev web origin)

| Method and path | Body or query | Response |
|---|---|---|
| `GET /health` | | `{ok, model: {profile, label}, rules: n, students: n, payments: n}` |
| `GET /config` | | `{default_profile, profiles:[{id,label}], today}` (labels only, no keys) |
| `POST /ask` | `{question, as_of?: "YYYY-MM-DD", profile?: string}` | `{answer: Answer, trace: [{tool, args, result_summary}], usage: {profile, model, calls, tokens_in, tokens_out, latency_ms}, as_of}` |
| `GET /samples` | | `{questions: [{id, text}]}` the 21 team questions (text only, never the key) |
| `GET /rules` | `as_of?` | `{as_of, rules: [{id, source, date, domain, text, status, effective_from, supersedes, versions[], annotation?}]}` |
| `GET /sources/{id}` | `as_of?` | rule, student or payment row for a cited id (phone masked) |
| `GET /data/students` | | `{rows: [clean records with raw], flags_summary}` |
| `GET /data/payments` | | `{rows: [clean records with candidates and match]}` |
| `POST /data/match-name` | `{name}` (free text) | For the Data Lab "try it" box. The server detects what was typed and returns `{kind: "name" | "phone" | "teacher", ...}`. `name`: the §3.3 result. `phone`: digits (any format) normalised per §3.2, returns `{kind, masked, students: [...]}`. `teacher`: any alias per `data/teachers.yaml`, returns `{kind, teacher: {id, name, display}, students: [...]}` (all statuses, rows shaped like the student list). Nothing detected: `{kind: "name", no_match: true, ...}`. |
| `POST /proposals/extract` | `{chat: string}` | `{proposals: [Proposal], ignored: [{time, speaker, text, reason, explanation}]}` |
| `GET /proposals` | `status?` | `{proposals: [Proposal]}` |
| `POST /proposals/{id}/approve` | `{decided_by: string}` | `{proposal, rules_changed: [rule id], impact: {reasked: [{question, before: Answer, after: Answer, changed: bool}], changed_ids: [...]}}` |
| `POST /proposals/{id}/reject` | `{decided_by, reason?}` | `{proposal}` |
| `POST /state/reset` | | clears overlay, proposals, logs (demo reset) |
| `GET /eval/results` | | contents of `eval/results.json` or `{results: null}` |

Errors: `{error: {code, message}}` with a proper HTTP status. `/ask` with both keys exhausted returns 503 `rate_limited` and `retry_after_s`.

Dev: API on `:8000`, web on `:5173` with CORS. Prod build: FastAPI serves `web/dist` at `/` so one command runs everything.

## 6. Update from chat

### 6.1 Extractor
Input is a pasted chat excerpt (format: `HH.MM Speaker: text`). One model call per excerpt (profile `default`) returns every line classified as `proposal` or `ignored`, then code validates it.

A line becomes a **proposal** only when all hold: the speaker has authority for the rule's domain (`data/people.yaml`); the line states a decision, not a question or an idea; it concerns an existing rule or a clear new one. A line that depends on a lower-level line (the "Boleh, ikut SOP..." answer to an admin question) is read together with that question.

```json
{
  "id": "p_01", "status": "pending",
  "op": "set_status | amend | add | retire",
  "rule_id": "K06", "new_status": null, "new_text": "Free trial berlangsung 25 menit. ...",
  "effective_from": "2026-12-15",
  "proposer": "Head Sales", "authority_ok": true,
  "evidence": { "time": "10.10", "quote": "mulai 15 Des free trial jadi 25 menit ya..." },
  "rationale": "Head Sales decided the new length; amends K06 only.",
  "created_at": "...", "decided_at": null, "decided_by": null
}
```

`amend` replaces the whole text of one rule with the same text minus/plus the changed fact. The code checks that `new_text` differs from the current text and only the intended fact changed (diff shown in the UI). `effective_from` comes from the chat ("mulai 15 Des"), otherwise the date of the chat.

Ignored reasons (enum): `chatter`, `acknowledgement`, `question_not_decision`, `no_authority`, `deferred_to_meeting`, `already_covered`. Each has a one-line Indonesian explanation. Expected output for the 12 Des chat is in `eval/gold.yaml` under `proposals` and the test must match it.

### 6.2 Approval
A proposal never changes rules. `POST /proposals/{id}/approve` appends a version to the overlay, marks it approved, then re-asks the questions whose last answer cited the changed rule (plus, when no earlier answers exist, the 21 samples whose gold sources include it) and returns `impact` (before, after, `changed`). `changed` is true when status, verdict or the set of numbers in the answer differs; wording changes do not count. Rejecting leaves everything as it was. After the 12 Des proposals are approved and `as_of` is 2026-12-15, questions 4 and 6 change and no other of the 21 does.

## 7. Evaluation (`eval/`)

CLI (AGY-BE chooses the module layout, entry points below are required):

| Command | Does |
|---|---|
| `uv run brain eval --profiles strong,alt,cheap --runs 3` | asks all 21 questions per run, grades against `eval/gold.yaml`, writes `eval/runs/*.jsonl` (resumable) and `eval/results.json` |
| `uv run brain eval --after-approval` | applies the expected proposals in a temp overlay, asks all 21 at `as_of` 2026-12-15, checks `changed == [4, 6]` and `after_approval.answers` |
| `uv run brain table` | prints the final markdown table |
| `uv run brain ask "<question>" [--profile alt] [--as-of 2026-12-14]` | one question |
| `uv run brain serve` | API and static web |

Grading (deterministic) is defined at the top of `eval/gold.yaml`. A question passes only when every check passes. Report per run: correct / 21, accuracy, tokens in and out, and per question the failed check.

Cost per 1,000 questions = (mean tokens in per question × input price + mean tokens out per question × output price) / 1e6 × 1000, using `price_usd_per_m` and `usd_idr` from `models.yaml`. Tokens come from the API `usage` of every call in the loop, retries included. State clearly that real spend is zero on the free tier and that the figure is list price.

`eval/results.json` shape (the Scorecard screen reads exactly this):

```json
{
  "generated_at": "2026-12-14T14:30:00+07:00", "as_of": "2026-12-14", "runs_per_model": 3,
  "usd_idr": 16500,
  "models": [{
    "profile": "strong", "model": "openai/gpt-oss-120b", "label": "GPT-OSS 120B",
    "runs": [{ "run": 1, "correct": 20, "total": 21, "accuracy": 0.952, "tokens_in": 0, "tokens_out": 0,
               "per_question": [{ "id": 1, "pass": true, "status": "answered", "failed": [] }] }],
    "mean_accuracy": 0.952, "tokens_per_question": { "in": 0, "out": 0 },
    "cost_usd_per_1000": 0, "cost_idr_per_1000": 0,
    "after_approval": { "changed": [4, 6], "ok": true }
  }]
}
```

Tests (`uv run pytest -q`, no network): cleaner reproduces `docs/fixtures/students.clean.json`; payment classes match; name matcher cases (Cherry, Budi Santoso, Dimas Prakoso, `0812-0000-0109`, rina s variants); as_of selection of rule versions; grader on hand-made answers; overlay append and reset; extractor post-validation. Live-model tests run only through the `eval` command.

## 8. Done when
1. `uv run brain serve` then the web app answers all 21 questions in the browser, each with sources.
2. `eval/results.json` has 2 required profiles × 3 runs (3rd profile optional) and the table prints.
3. Chat excerpt → proposals shown, ignored lines explained, approve → Q4 and Q6 answers change, nothing else does.
4. Swapping a model = editing one `model:` line in `models.yaml`; no other file changes.
5. README gives the run steps, the table and the measured cost; `.env` is not in the repo.
6. Web matches `design/DESIGN.md` at 375, 768 and 1440 px.

## 9. Deploy readiness (Vercel, later; local stays the primary path)
Goal: the same code runs locally with `uv run brain serve` and, with no rewrite, as one Vercel project (static web at `/`, FastAPI Function at `/api`). The deploy itself is a later slice owned by the orchestrator; these constraints keep it a small change.

Backend:
1. **State behind one interface.** Proposals, the rules overlay, the answer log and the answer cache go through `StateStore` (`get`, `put`, `list`, `delete` by key) with `FileStore` as the default (`data/state/`). `STATE_BACKEND=file` is the default; a hosted adapter (Vercel Blob or Redis) is added in the deploy slice by writing one class. No other module may write to disk outside `StateStore` (the eval runner's `eval/runs` and `eval/results.json` are CLI-only and exempt).
2. **Entrypoint.** `pyproject.toml` declares `[tool.vercel] entrypoint = "<module>:app"` pointing at the FastAPI app. All routes are already under `/api`. Importing the module must not touch the network or write files.
3. **Paths.** Read `data/`, `models.yaml` and `eval/gold.yaml` relative to a project root resolved once (env `BRAIN_ROOT`, else discovered from the package location), never from the current working directory.
4. **Config from the environment first.** Keys, `CORS_ORIGINS`, `STATE_BACKEND`, `RATE_LIMIT_PER_MIN` are read from environment variables; `.env` is only a local convenience and its absence is not an error when the variables exist.
5. **Light rate limit.** Optional per-IP limit on `/api/ask` and `/api/proposals/*` (in memory, best effort), off by default, enabled by `RATE_LIMIT_PER_MIN`. It is a courtesy guard for the free Groq tier, not a security boundary.
6. **Lean bundle.** Runtime dependencies only in `[project].dependencies` (dev tools in a dev group); nothing in `server/` imports pytest or the eval kit at request time.

Frontend:
1. `VITE_API_BASE` defaults to `/api` (same origin). The Vite dev server proxies `/api` to `http://localhost:8000`, so dev and production use the same URLs and CORS is not needed.
2. `base: '/'`, build output `web/dist`, no absolute filesystem or localhost URLs in source. Mock mode stays behind `VITE_MOCK` or `?mock=1`.
3. No secrets in the web bundle. Only `VITE_*` values that are safe to publish.
