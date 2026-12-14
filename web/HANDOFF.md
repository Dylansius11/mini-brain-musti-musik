# Frontend Handoff (AGY-FE)

Otak Mini by Musti Musik (`web/`), built against `design/DESIGN.md`, `SPEC.md` (including Section 5 `match-name` kinds and Section 9 deploy readiness), and Round 2 owner feedback (`.scratch/user-feedback-1.png` and `.scratch/user-feedback-2.png`).

## What changed in Round 2

- **Collapsible Left Sidebar Shell** ([AppShell.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/layout/AppShell.tsx)): replaced the full-width top navbar with a persistent left sidebar (248 px expanded, 68 px icon rail with tooltips, spring width transition, `[` shortcut, `localStorage` persistence, auto-collapse under 1024 px, mobile bottom tab bar under 768 px), plus a slim sticky context top bar (`Otak Mini / <Screen>`, single authoritative `DateControl`, calm inline offline/mock indicator that never shifts page layout).
- **Signature Element: 20-Key Rule Keyboard + Stage Readout** ([RuleKeyboard.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/tanya/RuleKeyboard.tsx), [StageReadout.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/tanya/StageReadout.tsx)): asymmetric 12-column hero on Tanya pairing headline + input (7 cols) with the live 5-line musical staff `StageReadout` (5 cols), anchored above a full-width 20-key piano keyboard (`K01`..`K20`) grouped by domain with sculptural ebony sharps. Hovering any key previews the rule; answering depresses cited keys in warm amber via spring physics; `conflict` depresses both keys out of phase with a dashed dissonant coral-amber SVG tension arc and `konflik` apex badge; `unknown` leaves all keys lifted with a quiet staff bar; `ambiguous` pulses candidate student black keys below the keybed. Optional WebAudio piano tone ([keyAudio.ts](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/lib/keyAudio.ts)) is OFF by default behind a speaker toggle persisted in `localStorage`.
- **Static Fallback Catalog & Lazy Loading** ([staticCatalog.ts](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/data/staticCatalog.ts), [client.ts](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/api/client.ts)): ships the 21 team question texts and 20 base rules statically so Tanya, the Rule Keyboard, and Aturan never render empty when the API is offline, while lazy-loading `mock.ts` (and its fixture JSONs), `CommandPalette`, and non-default screens (`DataScreen`, `AturanScreen`, `SkorScreen`, `KitScreen`).
- **Command Palette & Transitions** ([CommandPalette.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/layout/CommandPalette.tsx), [App.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/App.tsx)): `Ctrl/Cmd+K` jumps between screens or searches and asks any of the 21 team questions; screens transition via `AnimatePresence` (180 ms, skipped under `prefers-reduced-motion`).
- **Elevated Answer Card** ([AnswerCard.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/tanya/AnswerCard.tsx), [StatusBadge.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/ui/StatusBadge.tsx)): smooth word-fade streaming (~520 ms, skipped under reduced motion), distinct badge shapes per status, clickable source keys that also scroll-highlight on the Rule Keyboard, interactive ambiguous candidate cards with one-click `"Tanya M17"` re-ask, and compact `"Cara saya mencari"` trace + quiet token/latency usage line.
- **Data Screen Overhaul** ([DataScreen.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/screens/DataScreen.tsx), [StudentComparePanel.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/data/StudentComparePanel.tsx), [StudentsSection.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/data/StudentsSection.tsx), [NameMatcherBox.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/data/NameMatcherBox.tsx), [PaymentsSection.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/data/PaymentsSection.tsx)): `Siswa | Pembayaran` segmented switch, inline struck-through/highlighted diffs per changed cell with cleaner rule tooltips, `"Hanya yang berubah"` filter, interactive two-row Compare Tray with swap sides and live matcher score breakdown, live debounced query re-ranking (`name`/`phone`/`teacher` kinds), and a dedicated linked P01-M21-M08 ambiguity trio card.
- **Aturan & Skor Overhaul** ([AturanScreen.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/screens/AturanScreen.tsx), [UsulanPane.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/aturan/UsulanPane.tsx), [SkorScreen.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/screens/SkorScreen.tsx), [EvalHeatmap.tsx](file:///C:/Users/HP%20Victus/Documents/personal-projects/intern/musti-musik/web/src/components/skor/EvalHeatmap.tsx)): struck-through ignored chat lines with right-side margin notes, layout-morphing approval cards (`20 -> 25 menit`), side-by-side model comparison matrix with honest winner-per-metric markers (`Tidak ada pemenang (seri)` on ties), diagonal wave heatmap reveal with diff filter, and a full-width structured empty state with preview skeleton and `models.yaml` swap card.

## Checks run & build sizes

- `pnpm typecheck` (`tsc --noEmit`): 0 errors.
- `pnpm build` (`tsc -b && vite build`): 0 errors, 0 chunk warnings.
  - CSS: `70.88 kB` (`14.79 kB` gzip)
  - Initial route JS chunks: `index` `99.4 kB` gzip + `vendor-react` `15.6 kB` gzip + `vendor-motion` `32.0 kB` gzip + `vendor-ui` `34.3 kB` gzip (~181 kB total initial gzip across all 4 chunks, with route chunks lazy-loaded: `DataScreen` `9.2 kB`, `AturanScreen` `6.6 kB`, `SkorScreen` `6.1 kB`, `CommandPalette` `1.8 kB`, `mock` `10.6 kB` gzip).
- Playwright visual QA (`.scratch/take-shots2.mjs`, 2 full critique iterations):
  - Verified at `375x812`, `768x1024`, `1440x900`, `1568x880`, and `1920x1080` across Tanya (empty, conflict, ambiguous, offline), Data (Siswa compare + Pembayaran P01 trio), Aturan (proposals + after approval), Skor (side-by-side results + offline empty state), and Ctrl+K command palette.
  - 0 console errors, 0 page errors, 0 horizontal page overflow across all 5 widths.
- Hygiene checks: 0 em-dashes in `web/src` and `web/index.html`; 0 `localhost` URLs in `web/src`; no secrets or `.env` reads.

## Screenshot paths (gitignored in `.scratch/shots2/`)

- Offline reproductions of owner feedback at `1568x880`: `.scratch/shots2/offline-tanya-1568.png`, `.scratch/shots2/offline-skor-1568.png`
- Command palette: `.scratch/shots2/command-palette-1568.png`
- Tanya empty, conflict, ambiguous: `.scratch/shots2/tanya-{empty,conflict,ambiguous}-{375,768,1440,1568,1920}.png`
- Data (Siswa compare + RAW|CLEAN, Pembayaran P01 trio): `.scratch/shots2/data-{375,768,1440,1568,1920}.png`, `.scratch/shots2/data-payments-{375,1440}.png`
- Aturan (proposals + after approval): `.scratch/shots2/aturan-{proposals,approved}-{375,768,1440,1568,1920}.png`
- Skor (side-by-side comparison + diagonal heatmap): `.scratch/shots2/skor-{375,768,1440,1568,1920}.png`

## Could not verify yet

- Live FastAPI + Groq calls (`uv run brain serve` was intentionally not started per brief constraint so BE evals keep full Groq quota). All live API shapes match `SPEC.md` Section 5 and `server/brain/api.py`, and real `/api` mode remains the default when `?mock=1` is omitted.

## Next action

When the orchestrator clears the live pass after BE evals finish, run `uv run brain serve` and smoke-test `http://127.0.0.1:8000` (without `?mock=1`) across all four screens.
