# DESIGN: Otak Mini by Musti Musik

Product name in the UI: **Otak Mini**, with "Musti Musik" wordmark. Language of all UI copy: Indonesian, warm and direct, no marketing fluff, no em-dashes.

## 1. Idea
A backstage console for a piano school. The room is dark, one amber stage light, and the instrument is the metaphor: rules are **white keys**, data rows are **black keys**, payments are **amber keys**. Every answer is "played" from keys you can press to see where it came from. It must feel like it belongs to mustimusik.id (black stage, amber light, heavy Montserrat) and feel like a tool a founder would be proud to demo: calm, precise, a little theatrical at the moment an answer lands.

Hard no: purple gradients, glassmorphism stacks, emoji as icons, generic "AI sparkle", gradient text headlines, identical 3-card rows, centered-everything layouts, stock illustrations.

## 2. Brand assets
- Logo: `design/assets/logo-musti-musik.png` (200x50, white wordmark on transparent). Use it in the header at most 160 px wide. For large uses set the text "MUSTI MUSIK." in Montserrat 900, uppercase, letter-spacing -0.01em, instead of upscaling the PNG.
- Font: Montserrat variable (`@fontsource-variable/montserrat`). Ids and numbers: JetBrains Mono (`@fontsource-variable/jetbrains-mono`). No other fonts.
- Source of palette: measured on mustimusik.id (bg `rgb(16,16,16)`, amber `rgb(242,174,75)`, cream `rgb(247,245,240)`).

## 3. Tokens (put in `web/src/styles/tokens.css`, expose to Tailwind v4 via `@theme`)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#101010` | page |
| `--bg-1` | `#161616` | cards |
| `--bg-2` | `#1E1E1E` | raised, inputs |
| `--bg-3` | `#262626` | hover rows |
| `--line` | `rgba(247,245,240,0.09)` | borders |
| `--line-strong` | `rgba(247,245,240,0.18)` | focus-adjacent borders |
| `--text` | `#F7F5F0` | primary text |
| `--text-dim` | `#AAA9A5` | secondary |
| `--text-faint` | `#74736F` | hints (not for essential text) |
| `--amber` | `#F2AE4B` | brand, primary action, "answered" |
| `--amber-hi` | `#F7C377` | hover |
| `--amber-lo` | `#D98F2B` | pressed |
| `--amber-glow` | `rgba(242,174,75,0.32)` | card glow, focus halo |
| `--ink` | `#101010` | text on amber |
| `--st-unknown` | `#AAA9A5` | status "tidak tahu" |
| `--st-conflict` | `#FF7A66` | status "konflik" |
| `--st-ambiguous` | `#8DB9FF` | status "ambigu" |
| `--ok` | `#BDEB3A` | approved, passed, changed-for-the-better (use sparingly) |
| `--radius-card` | `20px` | cards |
| `--radius-pill` | `999px` | buttons, chips, inputs |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | all entrances |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | layout moves |

Type scale (Montserrat): display `clamp(2.5rem, 6vw, 4.5rem)` 800, h1 `2rem` 800, h2 `1.375rem` 700, body `1rem` 500, small `0.875rem` 500, label `0.75rem` 700 uppercase tracking 0.08em. Mono ids `0.8125rem`. Line-height 1.55 body, 1.1 display. Numbers in tables use tabular figures.

Elevation is light, not shadow: 1px border `--line`, hover raises border to `--amber` at 40% and adds `0 0 0 1px var(--amber-glow), 0 8px 40px -12px var(--amber-glow)`. Background: `--bg` plus a faint radial amber glow at the top centre (6% opacity) and a very subtle 5-line staff pattern (1px lines, 3% opacity) behind the hero only. No noise images.

Spacing grid 4 px. Content max width 1240 px, page padding 24 px (16 px at 375).

## 4. Signature elements (do these well, they are the design)

1. **Key chips.** A source id is a piano key. `K06` = white key (cream `#F7F5F0` bg, `--ink` text, bottom edge 3 px darker cream). `M17` = black key (`#000` bg, cream text, amber 1px top edge). `P01` = amber key (amber bg, ink text). 28 px high, mono font, rounded 6 px at the bottom, 4 px at the top. On press the key sinks 2 px and the shadow shrinks (80 ms). Click opens the source in a popover (desktop) or bottom sheet (mobile) via `GET /sources/{id}`: for a rule the text and version timeline, for a student the clean row with raw values struck through, for a payment the row and match reasons.
2. **Status badge.** Pill with icon and word, never colour alone: `Terjawab` (amber, check), `Tidak tahu` (grey, question mark), `Konflik` (coral, split arrows), `Ambigu` (blue, branch). The badge "lands" with a 200 ms scale from 0.92 and a single soft glow pulse.
3. **Keyboard loader.** While waiting for `/ask`, show a 14-key mini keyboard where keys depress in a gentle travelling wave (CSS or Motion, 1.2 s loop), text "Membaca aturan dan data…". Do not fake step-by-step progress. Respect reduced motion: static keys and a dot.
4. **Answer card anatomy.** Status badge, 1 to 3 sentence answer (18 px, line 1.5), row of key chips ("Sumber"), optional notes in dim text with an info icon, a collapsed "Cara kerja" row (tools called, tokens, latency, model label) that expands to a timeline. `conflict`: the card splits into two columns with a vertical divider and a small "bertentangan" label; each side shows its key chip and quoted rule text. `ambiguous`: candidate cards in a horizontal row, each with name, status dot, teacher, remaining sessions, its key chip; a line under them: "Sistem tidak memilih. Pastikan yang mana yang dimaksud."
5. **The moment of approval** (Usulan screen): after Setujui, the proposal card gets an `--ok` outline, then the impact panel slides in showing before and after answers as two stacked cards joined by a vertical amber connector, changed answers highlighted, unchanged ones collapsed to one line with a check "tidak berubah". Numbers count from old to new (20 → 25, 280 ms). This is the demo money shot.

## 5. App shell
- Top bar: logo (left), nav in the middle (desktop), model chip on the right (`GPT-OSS 120B`, with a green dot when `/health` is ok). Nav items: **Tanya**, **Data**, **Aturan**, **Skor**. The active item has an amber underline that slides between items (shared layout animation). On 375 px the nav becomes a bottom tab bar with 4 icons and labels, safe-area aware.
- Footer: tiny line "Data fiktif. Dibuat untuk seleksi AI Engineer." and a quiet "Reset demo" text button that confirms before calling `POST /state/reset`.
- Mock mode: when `VITE_MOCK=1` or `?mock=1`, use fixtures from `docs/fixtures/` and show a slim top banner "Data contoh, bukan hasil nyata". Never ship mock numbers as if real; the Skor screen in mock mode shows the banner on the table.
- Global: skip link, visible focus ring (2 px `--amber` with 3 px offset), keyboard: `/` focuses the question box, `Esc` closes popovers.

## 6. Screens

### 6.1 Tanya (default)
- Empty state: left-aligned display heading "Tanya apa saja soal Musti Musik." with the last word in `--amber`; one line of dim text: "Jawaban selalu menyebut sumbernya. Kalau tidak ada, saya bilang tidak tahu." Large pill input (56 px) with amber send button (arrow-up), placeholder "Contoh: Free trial berapa menit?".
- Below: the 21 questions as chips in three groups: **Aturan** (1-15), **Data** (16-21), grouped by `GET /samples` order; group label in the label style. Chips are pills with a key-press interaction. Clicking sends immediately.
- Date control: small pill "Per tanggal 14 Des 2026" that opens a date picker (default today from `/config`); changes `as_of`. When `as_of` differs from today show the pill in amber to signal time travel.
- Conversation: user message right-aligned pill, answer card left, full width up to 760 px. New messages scroll into view with a 300 ms slide and fade. Copy button on the answer text. Previous answers stay; a "Bersihkan" button clears.
- Error: 503 `rate_limited` shows a card "Groq sedang penuh. Coba lagi dalam {n} detik" with a live countdown and a retry button.

### 6.2 Data
Purpose: prove the data is cleaned before the model sees it.
- Header strip with 4 stats: `22 murid`, `3 guru dari 5 ejaan`, `1 nama kembar`, `4 temuan kualitas` (from `flags_summary`), count-up on load.
- **Students table, raw next to clean**, aligned row by row. Columns raw: Nama, No WA, Guru, Status, Join. Columns clean: ID, Nama, No WA (masked), Guru, Status, Sisa sesi, Join. A cell that changed gets an amber underline and a hover tooltip "Asli: `Yosua` → `Kak Yosua`". Flag chips per row (`Nama kembar`, `Nama 1 kata (K02)`, `Nomor 11 digit`, `Tanggal bisa DD/MM atau MM/DD`). Filter by teacher, status, search by name. On 375 px: a segmented control "Mentah | Bersih" switches the two views, rows become cards.
- **Coba cocokkan nama** panel: input; calls `POST /data/match-name`; shows candidates as horizontal bars (score 0 to 1) with labels `cocok`, `mirip`, and a result sentence: "2 murid cocok. Sistem tidak memilih." / "Tidak ada yang cocok. Mirip: Dimas Pratama (M05)." Preset buttons: `Cherry`, `Budi Santoso`, `Dimas Prakoso`, `0812-0000-0109`, `rina s`.
- **Pembayaran Desember** table: Tanggal, Pengirim, Nominal (Rp, thousand dots), Berita, Cocok dengan. The match cell shows the class badge (`Yakin`, `Lemah`, `Ambigu`) and candidate keys with scores; clicking opens reasons. P01 ambiguous is visually the loudest row.
- Explainer card at the bottom, 3 short points: why code cleans first, why the model never receives the table, why phone numbers are masked (K19). Plain language, no jargon dump.

### 6.3 Aturan
Two panes (stack on mobile).
- **Left: Daftar aturan.** Search, domain filter chips (admin, trial, worklist, onboarding, messaging, data, meeting), date control (`as_of`). Each rule: white key chip, source and date in dim text, text, status dot. Superseded rules show a muted style and "digantikan K06". Rules with versions show a tiny timeline dot row; click expands versions with effective dates. When a rule changed in the last approval, its row pulses once in `--ok`.
- **Right: Update dari chat.** Textarea (monospace) with a "Pakai contoh 12 Des" button, then **Cari usulan**. Result:
  - **Usulan** cards: operation label (`Ubah isi`, `Tahan aturan`), rule key chip, diff block (removed line coral tint, added line `--ok` tint, only changed words highlighted), the evidence as a chat quote with time and speaker, authority check line "Head Sales berwenang untuk aturan trial", effective date, rationale, buttons **Setujui** (amber) and **Tolak** (ghost). Status pill `Menunggu persetujuan`.
  - **Diabaikan** list under a divider: time, speaker, original line, reason chip and one-line explanation. The reasons are the point of this list, make them readable.
  - After **Setujui**: moment-of-approval animation (section 4.5). Needs a name field "Disetujui oleh" prefilled "Dylan" the first time.
- A small timeline at the bottom: Pending → Disetujui → Berlaku (date), so "berlaku mulai 15 Des" is visible.

### 6.4 Skor
- Title "Seberapa bisa dipercaya?" and a one-line sentence of how it is measured (21 pertanyaan, kunci jawaban tertulis tangan, 3 kali jalan per model, penilai tanpa LLM).
- **Main table** (this is the deliverable): Model | Run 1 | Run 2 | Run 3 | Rata-rata | Biaya per 1.000 pertanyaan. Run cells show `20/21` and a thin bar; the best mean row has an amber left edge. Costs show `Rp18.150` large and `$1,10` dim; footnote "Harga resmi Groq. Pemakaian nyata gratis."
- **Heatmap**: 21 columns (questions) by models × runs rows; cell = passed (`--ok` dim) or failed (coral) with a tooltip naming the failed check. Click a column to see the question text and the key. Highlights consistently failing questions.
- **Setelah persetujuan** strip: "Q4 dan Q6 berubah, 19 lainnya tetap" with check, per model.
- **Ganti model = satu baris**: code card showing the `model:` line of `models.yaml` and a diff of changing it. Honest, short.
- Loading skeletons in card shapes; empty state if `results` is null: "Belum ada hasil. Jalankan `uv run brain eval`."

## 7. Motion rules (use `motion/react`)
- Entrances: 240 to 360 ms, `--ease-out`, translateY 8 to 12 px plus opacity; stagger 40 ms, max 8 children.
- Layout: nav indicator and expanding panels use shared layout transitions (`layout`, `layoutId`), 280 ms.
- Presses: 80 ms down, 160 ms up. Hover only translates borders or glow, never size.
- Count-up numbers: 600 ms, `--ease-out`, only on first view.
- Nothing loops except the keyboard loader. No parallax, no scroll-jacking.
- `prefers-reduced-motion`: replace movement with opacity, disable the loader wave and count-up.

## 8. Responsive and accessibility
- Test widths 375, 768, 1440. No horizontal scroll at any of them except inside table wrappers with a visible scroll hint.
- Touch targets at least 44 px. Contrast at least WCAG AA (cream on `#101010` is about 17:1; `--text-faint` is for hints only).
- Status never by colour alone. Icon buttons have `aria-label`. Answer region is `aria-live="polite"`. Popovers trap focus and return it.
- Dark theme only.

## 9. Copy bank (use these, keep the tone)
- Empty answer area: "Pilih satu pertanyaan tim atau tulis sendiri."
- Unknown: "Tidak tahu. Tidak ada aturan atau data yang menjawabnya."
- Conflict: "Dua aturan bertentangan. Ini keduanya."
- Ambiguous: "Ada lebih dari satu kemungkinan. Sistem tidak memilih."
- Approve confirm: "Aturan baru berlaku setelah kamu setujui. Lanjut?"
- Rate limit: "Groq sedang penuh. Coba lagi dalam {n} detik."
