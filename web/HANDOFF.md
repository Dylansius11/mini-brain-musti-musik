# Frontend Handoff (AGY-FE)

Otak Mini by Musti Musik (`web/`), built against `design/DESIGN.md`, `SPEC.md` (including Section 9 deploy readiness), and `docs/briefs/FE.md`.

## Changed files

- Workspace & config:
  - `web/package.json`, `web/pnpm-lock.yaml`, `web/pnpm-workspace.yaml`
  - `web/vite.config.ts` (`base: '/'`, `outDir: 'dist'`, `/api` dev proxy to `http://localhost:8000`, manual vendor chunks)
  - `web/tsconfig.json`, `web/tsconfig.app.json`, `web/tsconfig.node.json`, `web/src/vite-env.d.ts`
  - `web/index.html` (Montserrat/JetBrains Mono dark root + inline SVG piano-key favicon)
  - `web/public/logo-musti-musik.png`
- Styles & utilities:
  - `web/src/styles/tokens.css` (all DESIGN.md CSS custom properties exposed via Tailwind v4 `@theme inline`)
  - `web/src/styles/global.css` (dark stage radial glow, hero staff pattern, piano key press states, 14-key wave loader, reduced-motion overrides)
  - `web/src/lib/format.ts` (Indonesian date, Rupiah, USD, percent helpers)
- API & mock layer:
  - `web/src/api/types.ts` (strict TypeScript types for every SPEC endpoint and `RateLimitError`)
  - `web/src/api/client.ts` (same-origin `/api` default via `VITE_API_BASE`, 503/429 rate-limit handling, defensive `/sources/{id}` normalization)
  - `web/src/api/mock.ts` + `web/src/fixtures/*.json` (stateful mock layer gated behind `VITE_MOCK=1` or `?mock=1`; `students.clean.internal.json` intentionally excluded per K19)
- Shell & primitives:
  - `web/src/components/layout/AppShell.tsx` (desktop top nav with shared-layout amber underline, mobile 4-tab bottom bar, model health chip, mock banner, offline notice, reset demo confirm)
  - `web/src/components/ui/KeyChip.tsx` (white `K*`, black `M*`, amber `P*` piano keys with 80ms 2px sink)
  - `web/src/components/ui/StatusBadge.tsx` (icon + word for all 4 statuses with land scale + glow pulse)
  - `web/src/components/ui/Primitives.tsx` (`Card`, `Button`, `Pill`)
  - `web/src/components/ui/KeyboardLoader.tsx` (14-key wave loader with reduced-motion fallback)
  - `web/src/components/ui/Overlay.tsx` (Radix Popover on desktop / bottom Sheet on mobile + Tooltip)
  - `web/src/components/ui/CountUp.tsx`
  - `web/src/components/SourceKeyChip.tsx` (lazy `/sources/{id}` viewer for rules, students with raw strike-through, and payments with match reasons)
- Screens:
  - `web/src/screens/TanyaScreen.tsx` + `web/src/components/tanya/{AnswerCard,DateControl,RateLimitCard}.tsx`
  - `web/src/screens/DataScreen.tsx` + `web/src/components/data/{StudentsSection,NameMatcherBox,PaymentsSection}.tsx`
  - `web/src/screens/AturanScreen.tsx` + `web/src/components/aturan/{RulesListPane,UsulanPane,WordDiff,ApprovalImpactPanel}.tsx`
  - `web/src/screens/SkorScreen.tsx` + `web/src/components/skor/EvalHeatmap.tsx`
  - `web/src/screens/KitScreen.tsx` (hidden `?kit=1` primitive showcase)
  - `web/src/App.tsx`, `web/src/main.tsx`

## Commit list

1. `b47991f` `feat(web): add design tokens, app shell, typed API client and mock layer`
2. `4c5eb4e` `chore(web): scaffold Vite React Tailwind workspace and fixtures`
3. `810249f` `feat(web): build core UI primitives and hidden kit preview`
4. `b63d758` `feat(web): add SourceKeyChip popover and mobile sheet`
5. `30b019f` `feat(web): build Tanya screen with 21 samples, four statuses and trace`
6. `a7abd9f` `feat(web): add raw vs clean students table with filters and mobile view`
7. `f1bc907` `feat(web): build Data screen with stats, name matcher and payments table`
8. `4334663` `feat(web): add Aturan rules list with domain filters and version timeline`
9. `0115d20` `feat(web): add Usulan chat extraction, word-level diff and ignored reasons`
10. `f8f90cf` `feat(web): add approval impact panel with before-after connector and count-up`
11. `f316bcd` `feat(web): build Skor screen with comparison table, heatmap and model card`
12. `7e83f83` `chore(web): align API base and Vite proxy with deploy readiness contract`
13. `a4f2d5f` `fix(web): polish conflict split layout, mobile overflow, 768px cards and favicon`
14. `7e3f739` `docs(web): handle 429 rate-limit status and add frontend handoff report`
15. Follow-up commit: support `POST /data/match-name` `{ kind: "name" | "phone" | "teacher" }` contract in types, mock layer, and `NameMatcherBox`.

## Checks run

- `pnpm build` (`tsc -b && vite build`): passed cleanly with 0 TypeScript errors and 0 Vite chunk warnings (`dist/assets/index-*.js` ~404 kB, `vendor-react` ~50 kB, `vendor-motion` ~97 kB, `vendor-ui` ~104 kB).
- Playwright visual and functional suite (`.scratch/take-shots.mjs` against `vite preview` in `?mock=1` mode):
  - All 21 sample questions verified end to end (answered, conflict, ambiguous, unknown).
  - Approval flow verified (`Pakai contoh 12 Des` -> `Cari usulan` -> `Setujui` both `p_01` and `p_02` -> before/after impact cards + `20 -> 25 menit` + `K06` and `K09` updated in left pane).
  - 0 console errors, 0 page errors.
  - 0 horizontal page overflow (`scrollWidth <= innerWidth`) across `375`, `768`, and `1440` px on all 4 screens plus approval state.
  - Reduced-motion media query verified cleanly.
- Hygiene checks: 0 em-dashes in `web/src` and `web/index.html`; 0 `localhost` strings in `web/src`; no `.env` reads or hardcoded keys; `students.clean.internal.json` excluded from `web/`.
- Contract cross-check against `server/brain/api.py` and `server/brain/matchers.py` (read-only): verified `/api/sources/{id}` (`{ kind, data }`), `/api/data/match-name`, `/api/eval/results` (`{ results: null }`), and 503/429 `rate_limited` responses match the frontend client.

## Screenshot paths (gitignored in `.scratch/shots/`)

- Tanya empty: `.scratch/shots/tanya-empty-375.png`, `.scratch/shots/tanya-empty-768.png`, `.scratch/shots/tanya-empty-1440.png`
- Tanya answers (all 4 statuses + `K06` popover on 1440): `.scratch/shots/tanya-answers-375.png`, `.scratch/shots/tanya-answers-768.png`, `.scratch/shots/tanya-answers-1440.png`
- Data lab (raw vs clean, Cherry matcher, payments): `.scratch/shots/data-375.png`, `.scratch/shots/data-768.png`, `.scratch/shots/data-1440.png`
- Aturan + extracted proposals: `.scratch/shots/aturan-375.png`, `.scratch/shots/aturan-768.png`, `.scratch/shots/aturan-1440.png`
- Approval moment (before/after connector + count-up): `.scratch/shots/aturan-approval-375.png`, `.scratch/shots/aturan-approval-768.png`, `.scratch/shots/aturan-approval-1440.png`
- Skor (table, heatmap, after-approval strip, model card): `.scratch/shots/skor-375.png`, `.scratch/shots/skor-768.png`, `.scratch/shots/skor-1440.png`

## Assumptions

- `server/HANDOFF.md` was not yet present and the FastAPI server was not running on `:8000` during the FE run, so end-to-end browser verification ran in `?mock=1` mode while real-API compatibility was cross-checked statically against `server/brain/api.py` and `server/brain/matchers.py`.
- `POST /data/match-name` now implements the updated SPEC Section 5 `{ kind: "name" | "phone" | "teacher" }` response shapes in both live API types and mock mode (`0812-0000-0109` renders masked phone lookup, `rina s` renders teacher heading with student list).
- On `UsulanPane`, approving a proposal whose `effective_from` is later than the current `as_of` (such as `K06` on `2026-12-15`) automatically advances the `as_of` date selector to that effective date so the updated rule text is immediately visible in the left pane.

## Risks

- Live-API smoke testing against `uv run brain serve` has not been executed yet because AGY-BE is still finishing its final tests and eval run.
- `web/src/api/mock.ts` statically imports the fixture JSON files (~50 kB raw) into the main bundle; acceptable for a hack take-home (113 kB gzipped), and can be lazy-imported later if bundle trimming is needed.

## Next action

Once AGY-BE finishes `server/HANDOFF.md` and `eval/results.json`, run `uv run brain serve` and smoke-test all four screens at `http://localhost:8000` (without `?mock=1`) to confirm live LLM answers, real approval impact, and real eval results render end to end.
