import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../../lib/format'
import type { SampleQuestion } from '../../api/types'

interface QuestionBoardProps {
  questions: SampleQuestion[]
  askedTexts: Set<string>
  disabled: boolean
  onPick: (text: string) => void
  /** Empty chat: always open, no toggle. With a chat: open by default, can be folded. */
  collapsible: boolean
}

function QuestionButton({
  q,
  asked,
  disabled,
  tone,
  onPick,
}: {
  q: SampleQuestion
  asked: boolean
  disabled: boolean
  tone: 'rule' | 'data'
  onPick: (text: string) => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onPick(q.text)}
      className="group flex items-start gap-3 min-h-[48px] w-full rounded-[12px] border border-line bg-bg-1 px-3.5 py-2.5 text-left text-sm text-text transition-[transform,border-color,background-color] duration-150 hover:border-amber/45 hover:bg-bg-2 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
    >
      <span
        className={cn(
          'font-mono text-xs font-bold group-hover:text-amber transition-colors shrink-0 pt-0.5 tabular-nums',
          tone === 'data' ? 'text-amber/80' : 'text-text-faint',
        )}
      >
        {String(q.id).padStart(2, '0')}
      </span>
      <span className="leading-snug flex-1">{q.text}</span>
      {asked && (
        <Check
          className="w-4 h-4 text-ok shrink-0 mt-0.5"
          strokeWidth={2.25}
          aria-label="Sudah ditanya"
        />
      )}
    </button>
  )
}

export function QuestionBoard({
  questions,
  askedTexts,
  disabled,
  onPick,
  collapsible,
}: QuestionBoardProps) {
  const [open, setOpen] = useState(true)
  const expanded = !collapsible || open
  const ruleQuestions = questions.filter((q) => q.id <= 15)
  const dataQuestions = questions.filter((q) => q.id > 15)
  const askedCount = questions.filter((q) => askedTexts.has(q.text)).length

  return (
    <section aria-label="Pertanyaan tim" className="space-y-6 pt-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        {collapsible ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-2 cursor-pointer bg-transparent border-0 p-0 text-lg font-bold tracking-tight text-text"
          >
            Pertanyaan tim
            <span className="font-mono text-xs font-normal text-text-faint">
              {askedCount} dari {questions.length} sudah ditanya
            </span>
            <ChevronDown
              className={cn('w-4 h-4 text-text-dim transition-transform', expanded && 'rotate-180')}
              strokeWidth={2}
            />
          </button>
        ) : (
          <h2 className="text-lg font-bold tracking-tight text-text m-0">Pertanyaan tim</h2>
        )}
        <p className="text-xs sm:text-sm text-text-dim m-0">
          Pilih satu pertanyaan untuk langsung menguji jawaban beserta sumbernya.
        </p>
      </div>

      {expanded && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim m-0">
                Aturan perusahaan
              </h3>
              <span className="font-mono text-xs text-text-faint">01 - 15</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ruleQuestions.map((q) => (
                <QuestionButton
                  key={q.id}
                  q={q}
                  tone="rule"
                  asked={askedTexts.has(q.text)}
                  disabled={disabled}
                  onPick={onPick}
                />
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-amber m-0">
                Data murid & bayar
              </h3>
              <span className="font-mono text-xs text-text-faint">16 - 21</span>
            </div>
            <div className="space-y-2">
              {dataQuestions.map((q) => (
                <QuestionButton
                  key={q.id}
                  q={q}
                  tone="data"
                  asked={askedTexts.has(q.text)}
                  disabled={disabled}
                  onPick={onPick}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
