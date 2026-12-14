# Musti Musik "Company Brain Mini"

Take-home (AI Engineer, 24h limit). A small system that answers team questions from 20 company rules (K01-K20) and two messy tables (students, payments), says "tidak tahu" or "konflik" when it must, is measured on 2 models, and updates its rules from chat only after a human approves.

mode: hack
max_agents: 2

## Read first
- `SPEC.md`: the contract (answer schema, API, retrieval rules, update flow). Source of truth.
- `eval/gold.yaml`: the answer key. Models never see it. Do not weaken it to make a score pass.
- `design/DESIGN.md`: brand, tokens, screens. `docs/briefs/`: one brief per agent.

## Layout and ownership (no two agents edit the same file)
| Path | Owner |
|---|---|
| `SPEC.md`, `AGENTS.md`, `docs/`, `design/`, `eval/gold.yaml`, `data/`, `models.yaml` | orchestrator (main OMP session) |
| `server/`, `tests/`, `eval/*.py`, `eval/variants.yaml`, `eval/runs/`, `eval/results.json`, `pyproject.toml`, `uv.lock` | AGY-BE |
| `web/` | AGY-FE |

A contract change is requested from the orchestrator, never edited in place.

## Hard rules
- `.env` is secret. Never read it from the web app, never print or log a key, never commit it.
- Knowledge is not in prompts. Rules come from `data/rules.yaml` at runtime. Models are named only in `models.yaml`.
- K19: full phone numbers never appear in logs. Mask to `0812****0109`.
- K18: the agent never sends a message to a customer. No send function exists.
- Rule changes are proposals. `data/rules.yaml` (seed) is never edited at runtime; only the approve endpoint appends to `data/state/rules.overlay.yaml`.
- No em-dashes in copy or docs.

## Commits
Small units, 50 to 450 changed lines, one behaviour each. Subject `feat|fix|refactor|test|docs|perf|chore(scope): <outcome in plain words>`; body states why and proof, not a file list. Every commit passes its own check (server: `uv run pytest -q`; web: `pnpm build`). Stage only your own paths and commit with a pathspec (`git commit -m ... -- <paths>`). On `index.lock`, wait a second and retry. No force-push, no amend of shared history, no agent attribution.

## Run
See `README.md` (written at the end). Python via `uv`, web via `pnpm`.
