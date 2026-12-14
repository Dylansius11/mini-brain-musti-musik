# Brief: AGY-FE (the UI, "Otak Mini by Musti Musik")

You are the frontend designer-engineer for "Company Brain Mini", a take-home for Musti Musik's AI Engineer role. The UI is a large part of how it will be judged and demoed in a 5-minute video. Target: award-level polish, specific to this brand, not a template. The founder asks the author to explain and change code live, so components stay small and readable.

## Read first, in this order
1. `design/DESIGN.md` (complete art direction: tokens, signature elements, 4 screens, motion, copy). This is binding.
2. `AGENTS.md` (rules, ownership, commits) and `SPEC.md` sections 2, 3.3, 3.4, 5, 6, 7 (shapes your screens consume).
3. `docs/fixtures/*.json` (real shapes of every response; `ask.json` has all 21 sample answers, all four statuses). Fixtures marked `_mock` are examples, never present them as real results.
4. Skills, read the first three fully, the others on need: `C:/Users/HP Victus/Documents/agenthub-optimization/agenthub/skills/fe-lead/SKILL.md`, `.../fe-direction/SKILL.md`, `.../fe-motion/SKILL.md`, `.../vendor/emil/emil-design-eng/SKILL.md` (press feel, easing), `.../vendor/impeccable/impeccable/SKILL.md` (use for the critique pass at the end).
5. Look at the real brand once: https://mustimusik.id/sekolahmusik/ (dark stage, amber pill buttons, Montserrat). The logo file is `design/assets/logo-musti-musik.png`.

## Target (files you own)
`web/**` only, including `web/HANDOFF.md`. Copy what you need from `design/assets/` and `docs/fixtures/` into `web/` (read-only sources). Do not touch `server/`, `data/`, `eval/`, `docs/`, `design/`, `SPEC.md`, `.env`.

## Stack (decided)
Vite + React 19 + TypeScript strict + Tailwind CSS v4 (`@tailwindcss/vite`, tokens via `@theme`) + `motion` (import from `motion/react`) + `lucide-react` (stroke 1.75) + `@tanstack/react-query` for fetching + `@fontsource-variable/montserrat` and `@fontsource-variable/jetbrains-mono`. `pnpm`. No chart library: heatmap and bars are CSS or inline SVG. No component library kit that imposes a look; small accessible primitives built by you (use Radix primitives only for popover, dialog, tooltip if needed). Dev port 5173; API base from `VITE_API_BASE` (default `http://localhost:8000/api`); mock mode via `VITE_MOCK=1` or `?mock=1` serving fixtures with an artificial 500 to 900 ms delay on `/ask`.

## Change (build in this order; each is one or two commits)
1. Scaffold, tokens (`web/src/styles/tokens.css`), fonts, app shell (top bar, nav, model chip, footer, mock banner), API client with typed responses from SPEC, mock layer.
2. Primitives: `KeyChip` (white, black, amber keys with press feel), `StatusBadge`, `Card`, `Button`, `Pill`, `KeyboardLoader`, `Popover`/`Sheet`, `Tooltip`. A hidden `?kit=1` page shows them all for review.
3. Tanya screen: empty state, 21 sample chips, input, date control, answer cards for all four statuses (including the split conflict card and candidate cards), "Cara kerja" trace, 503 rate-limit card.
4. Source popover for key chips (`/sources/{id}`).
5. Data screen: stats, raw vs clean students table with change highlights and flag chips, filters; mobile segmented view.
6. Name-match box and payments table with match badges and candidate scores.
7. Aturan screen: rules list, filters, `as_of`, version timeline, superseded styling.
8. Usulan flow: chat textarea with the 12 Des sample, proposal cards with word-level diff, evidence quote, authority line, ignored list with reasons.
9. Approve/reject and the impact panel with before-after cards and count-up (the money shot in DESIGN 4.5).
10. Skor screen: main table, heatmap, after-approval strip, "ganti model = satu baris" card, empty and loading states.
11. Polish: 375/768/1440 pass, keyboard and focus, reduced motion, contrast, skeletons, bundle sanity.
12. Real-API pass when `server/HANDOFF.md` exists and the API runs: make real the default, keep mock behind the flag, fix shape mismatches.

## Acceptance (observable)
- `pnpm build` passes with no TypeScript errors; `pnpm dev` serves the app.
- In mock mode every one of the 21 sample questions returns a correct card; conflict, ambiguous, unknown cards look different and are readable without colour.
- Screenshots at 375, 768 and 1440 for each of the 4 screens plus the approval moment, saved in `.scratch/shots/` (this folder is gitignored; do not commit images). Take them with Playwright. Look at them yourself and fix what is ugly, crowded, misaligned or generic before reporting.
- No horizontal page scroll at 375. Touch targets at least 44 px. Focus ring visible. Reduced motion respected.
- No console errors. No hard-coded API keys. No em-dashes in copy. All UI text Indonesian.

## Taste checks before you report (fail any = fix)
Does it look like it belongs to mustimusik.id? Are key chips instantly legible and satisfying to press? Does the answer card hierarchy read in one second? Is the approval moment worth a video clip? Any purple, glass blur, emoji icon, centered hero, three identical cards, or lorem? Remove them.

## Rules
Commit small (50 to 450 lines, one behaviour), format and gates in `AGENTS.md` (`pnpm build` before each commit), stage only `web/` with a pathspec. No placeholder or "coming soon" screens. If the API contract is unclear, assume the fixture shape, note it in `web/HANDOFF.md` under "Assumptions".

## Return (final message, also in `web/HANDOFF.md`)
Changed files, commit list, checks run, screenshot paths, assumptions, risks, one next action.
