import { useState, type FormEvent } from 'react'
import { ArrowUp, History, ListChecks } from 'lucide-react'
import type { SampleQuestion } from '../../api/types'
import { cn } from '../../lib/format'
import { AdaptiveOverlay } from '../ui/Overlay'

export interface HistoryEntry {
  id: string
  question: string
  asOf: string
  /** answer status when it came back, so the list shows what each answer was */
  status?: string
}

/** Questions picked to show every answer type in one click. */
const FEATURED: Array<{ id: number; label: string; hint: string; tone: string }> = [
  { id: 4, label: 'Durasi free trial', hint: 'jawaban dari aturan', tone: 'bg-ok' },
  { id: 6, label: 'Budget 700 rb', hint: 'dua aturan bentrok', tone: 'bg-st-conflict' },
  { id: 9, label: 'Trial ulang', hint: 'tidak ada aturannya', tone: 'bg-st-unknown' },
  { id: 17, label: 'Sisa sesi Budi Santoso', hint: 'dua murid bernama sama', tone: 'bg-st-ambiguous' },
  { id: 18, label: 'Cherry sudah bayar?', hint: 'dua Cherry, satu pembayaran', tone: 'bg-st-ambiguous' },
  { id: 16, label: 'Murid aktif Kak Rina', hint: 'hitung dari data bersih', tone: 'bg-ok' },
]

const STATUS_LABEL: Record<string, string> = {
  answered: 'Terjawab',
  unknown: 'Tidak tahu',
  conflict: 'Konflik',
  ambiguous: 'Ambigu',
}

interface ComposerProps {
  input: string
  onInput: (value: string) => void
  onSubmit: (e: FormEvent) => void
  onPick: (text: string) => void
  onJump: (id: string) => void
  disabled: boolean
  questions: SampleQuestion[]
  history: HistoryEntry[]
}

export function Composer({
  input,
  onInput,
  onSubmit,
  onPick,
  onJump,
  disabled,
  questions,
  history,
}: ComposerProps) {
  const [listOpen, setListOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const byId = new Map(questions.map((q) => [q.id, q.text]))

  const chipBase =
    'inline-flex min-h-[36px] shrink-0 items-center gap-2 rounded-pill border border-line-strong bg-bg-1 px-3 text-xs font-semibold text-text-dim transition-colors hover:border-amber/45 hover:text-text disabled:opacity-50 cursor-pointer'

  return (
    <div className="sticky bottom-[56px] z-20 -mx-1 bg-gradient-to-t from-bg from-70% to-transparent px-1 pb-3 pt-8 md:bottom-0">
      <div className="max-w-[820px] space-y-2.5">
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scroll-x-hint" role="group" aria-label="Pertanyaan cepat">
          <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.08em] text-text-faint">
            Coba
          </span>
          <AdaptiveOverlay
            open={listOpen}
            onOpenChange={setListOpen}
            title={`Semua pertanyaan tim (${questions.length})`}
            contentClassName="w-[460px]"
            trigger={
              <button type="button" className={cn(chipBase, 'text-amber border-amber/35')}>
                <ListChecks className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Semua {questions.length}
              </button>
            }
          >
            <ul className="m-0 list-none space-y-1.5 p-0">
              {questions.map((q) => (
                <li key={q.id}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setListOpen(false)
                      onPick(q.text)
                    }}
                    className="group flex w-full min-h-[44px] items-start gap-3 rounded-[12px] border border-line bg-bg-2/60 px-3 py-2 text-left text-sm text-text transition-colors hover:border-amber/45 hover:bg-bg-2 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="shrink-0 pt-0.5 font-mono text-xs font-bold tabular-nums text-text-faint group-hover:text-amber">
                      {String(q.id).padStart(2, '0')}
                    </span>
                    <span className="leading-snug">{q.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </AdaptiveOverlay>

          {history.length > 0 && (
            <AdaptiveOverlay
              open={historyOpen}
              onOpenChange={setHistoryOpen}
              title={`Riwayat sesi ini (${history.length})`}
              contentClassName="w-[460px]"
              trigger={
                <button type="button" className={chipBase}>
                  <History className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Riwayat {history.length}
                </button>
              }
            >
              <ol className="m-0 list-none space-y-1.5 p-0">
                {[...history].reverse().map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryOpen(false)
                        onJump(h.id)
                      }}
                      className="flex w-full min-h-[44px] flex-col items-start gap-0.5 rounded-[12px] border border-line bg-bg-2/60 px-3 py-2 text-left transition-colors hover:border-amber/45 hover:bg-bg-2 cursor-pointer"
                    >
                      <span className="text-sm leading-snug text-text">{h.question}</span>
                      <span className="font-mono text-[11px] text-text-faint">
                        {h.status ? (STATUS_LABEL[h.status] ?? h.status) : 'menunggu'} · per {h.asOf}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </AdaptiveOverlay>
          )}

          <span className="h-5 w-px shrink-0 bg-line-strong" aria-hidden="true" />
          {FEATURED.map((f) => {
            const text = byId.get(f.id)
            if (!text) return null
            return (
              <button
                key={f.id}
                type="button"
                disabled={disabled}
                onClick={() => onPick(text)}
                title={`${text} (${f.hint})`}
                className={chipBase}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', f.tone)} aria-hidden="true" />
                {f.label}
              </button>
            )
          })}
        </div>

        <form onSubmit={onSubmit} className="relative flex items-center">
          <label htmlFor="ask-input-composer" className="sr-only">
            Tulis pertanyaan untuk Otak Mini
          </label>
          <input
            id="ask-input-composer"
            type="text"
            value={input}
            onChange={(e) => onInput(e.target.value)}
            placeholder="Tanya lagi soal aturan, murid, atau pembayaran..."
            autoComplete="off"
            className="h-[52px] w-full rounded-pill border border-line-strong bg-bg-2 pl-5 pr-14 text-sm text-text shadow-[0_8px_30px_-12px_rgba(0,0,0,0.9)] placeholder:text-text-faint transition-[border-color,box-shadow] duration-200 focus:border-amber focus:shadow-[0_0_0_3px_var(--amber-glow)] focus:outline-none sm:text-base"
          />
          <button
            type="submit"
            disabled={!input.trim() || disabled}
            aria-label="Kirim pertanyaan"
            className="absolute right-1.5 inline-flex h-10 w-10 items-center justify-center rounded-pill bg-amber text-ink transition-[transform,background-color] duration-150 hover:bg-amber-hi active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2.25} />
          </button>
        </form>
      </div>
    </div>
  )
}
