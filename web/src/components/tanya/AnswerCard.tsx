import { useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  ChevronDown,
  Copy,
  Check,
  Info,
  Wrench,
  Clock,
  Split,
  ArrowUpRight,
} from 'lucide-react'
import type { AskResponse } from '../../api/types'
import { cn } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Card, Pill } from '../ui/Primitives'
import { StatusBadge } from '../ui/StatusBadge'

interface AnswerCardProps {
  questionText: string
  response: AskResponse
  animate?: boolean
  onReaskCandidate?: (nextQuestion: string) => void
  onFocusRuleKey?: (ruleId: string) => void
}

function parseCandidateStatus(label: string): 'active' | 'paused' | 'stopped' | null {
  const lower = label.toLowerCase()
  if (lower.includes('berhenti') || lower.includes('stop')) return 'stopped'
  if (lower.includes('cuti')) return 'paused'
  if (lower.includes('aktif')) return 'active'
  return null
}

function splitCandidateLabel(label: string): { name: string; meta: string | null } {
  const match = label.match(/^([^(]+)\(([^)]+)\)$/)
  if (match) {
    return { name: match[1].trim(), meta: match[2].trim() }
  }
  return { name: label, meta: null }
}

function buildReaskQuestion(originalQuestion: string, candidateId: string, candidateName: string): string {
  const clean = originalQuestion.trim().replace(/\?+$/, '')
  return `${clean} (khusus ${candidateName}, ${candidateId})?`
}

function StreamingAnswerText({ text, animate }: { text: string; animate: boolean }) {
  const reduceMotion = useReducedMotion()
  const words = useMemo(() => text.split(' '), [text])

  if (!animate || reduceMotion) {
    return (
      <p className="text-[1.125rem] leading-[1.6] font-medium text-text m-0 max-w-[68ch]">
        {text}
      </p>
    )
  }

  // Spread word reveals across ~520ms total regardless of length
  const step = Math.min(0.032, 0.52 / Math.max(words.length, 1))

  return (
    <p className="text-[1.125rem] leading-[1.6] font-medium text-text m-0 max-w-[68ch]">
      {words.map((word, idx) => (
        <motion.span
          key={`${idx}-${word}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.2,
            delay: idx * step,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="inline-block mr-[0.28em]"
        >
          {word}
        </motion.span>
      ))}
    </p>
  )
}

export function AnswerCard({
  questionText,
  response,
  animate = true,
  onReaskCandidate,
  onFocusRuleKey,
}: AnswerCardProps) {
  const { answer, trace, usage, as_of } = response
  const [traceOpen, setTraceOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const reduceMotion = useReducedMotion()

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(answer.answer)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // clipboard blocked
    }
  }

  const cardAccent =
    answer.status === 'conflict'
      ? 'conflict'
      : answer.status === 'ambiguous'
        ? 'ambiguous'
        : 'none'

  const latencySec = (usage.latency_ms / 1000).toFixed(1).replace('.', ',')
  const totalTokens = usage.tokens_in + usage.tokens_out

  return (
    <motion.div
      initial={animate && !reduceMotion ? { opacity: 0, y: 10 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="w-full max-w-[820px]"
    >
      <Card
        accent={cardAccent}
        className={cn(
          'space-y-4 p-5 sm:p-6',
          answer.status === 'conflict' && 'bg-st-conflict/[0.03]',
          answer.status === 'ambiguous' && 'bg-st-ambiguous/[0.03]',
        )}
      >
        {/* Header: Status + Verdict + Copy */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={answer.status} animate={animate} />
            {answer.status === 'answered' && answer.verdict && (
              <Pill tone={answer.verdict === 'yes' ? 'ok' : 'conflict'}>
                {answer.verdict === 'yes' ? 'Ya' : 'Tidak'}
              </Pill>
            )}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            aria-label="Salin jawaban"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-pill text-xs font-semibold text-text-dim hover:text-text hover:bg-bg-2 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-ok" strokeWidth={2} />
                <span className="text-ok">Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Salin</span>
              </>
            )}
          </button>
        </div>

        {/* Main Answer Copy (streams in smoothly) */}
        <StreamingAnswerText text={answer.answer} animate={animate} />

        {answer.status === 'unknown' && answer.candidates.length === 0 && (
          <div className="rounded-[14px] border border-dashed border-line-strong bg-bg-2/50 px-4 py-3">
            <p className="m-0 text-sm font-semibold text-text">
              Ini hasil yang benar, bukan error.
            </p>
            <p className="m-0 mt-1 text-sm leading-relaxed text-text-dim">
              Belum ada aturan atau data yang membahas hal ini, jadi Otak Mini memilih diam
              daripada mengarang. Kalau ini seharusnya diatur, tulis keputusannya di chat tim
              lalu proses lewat tab Aturan.
            </p>
          </div>
        )}

        {/* Conflict Split View with visible seam */}
        {answer.status === 'conflict' && answer.positions.length >= 2 && (
          <div className="rounded-[14px] border border-st-conflict/35 bg-bg-2/70 p-4">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-5 items-stretch">
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center gap-2">
                  <SourceKeyChip sourceId={answer.positions[0].source} asOf={as_of} />
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim">
                    Posisi 1
                  </span>
                </div>
                <p className="m-0 text-sm text-text leading-relaxed">
                  &ldquo;{answer.positions[0].says}&rdquo;
                </p>
              </div>

              {/* Dedicated middle seam column */}
              <div className="flex sm:flex-col items-center justify-center gap-2">
                <div className="h-px flex-1 sm:h-auto sm:w-px bg-st-conflict/35" />
                <span className="inline-flex items-center gap-1 rounded-[6px] border border-st-conflict/45 bg-bg-1 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-st-conflict shrink-0">
                  <Split className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                  bertentangan
                </span>
                <div className="h-px flex-1 sm:h-auto sm:w-px bg-st-conflict/35" />
              </div>

              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center gap-2">
                  <SourceKeyChip sourceId={answer.positions[1].source} asOf={as_of} />
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim">
                    Posisi 2
                  </span>
                </div>
                <p className="m-0 text-sm text-text leading-relaxed">
                  &ldquo;{answer.positions[1].says}&rdquo;
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Ambiguous Candidate Cards (with interactive pick-to-reask!) */}
        {answer.candidates.length > 0 && (
          <div className="space-y-3">
            {answer.status === 'unknown' && (
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim m-0">
                Paling mirip (bukan kecocokan pasti)
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {answer.candidates.map((cand) => {
                const parsed = splitCandidateLabel(cand.label)
                const st = parseCandidateStatus(cand.label)
                return (
                  <div
                    key={cand.id}
                    className={cn(
                      'rounded-[14px] border p-4 flex flex-col justify-between gap-3',
                      answer.status === 'ambiguous'
                        ? 'border-st-ambiguous/40 bg-st-ambiguous/[0.06]'
                        : 'border-line-strong bg-bg-2/60',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {st && (
                            <span
                              className={cn(
                                'h-2 w-2 rounded-full shrink-0',
                                st === 'active'
                                  ? 'bg-ok'
                                  : st === 'paused'
                                    ? 'bg-amber'
                                    : 'bg-text-faint',
                              )}
                              aria-hidden="true"
                            />
                          )}
                          <span className="text-sm font-bold text-text truncate">
                            {parsed.name}
                          </span>
                        </div>
                        {parsed.meta && (
                          <p className="mt-1 text-xs text-text-dim m-0">{parsed.meta}</p>
                        )}
                      </div>
                      <SourceKeyChip sourceId={cand.id} asOf={as_of} />
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                      <span className="text-xs font-mono text-text-dim truncate">
                        {cand.detail ?? cand.id}
                      </span>
                      {onReaskCandidate && (
                        <button
                          type="button"
                          onClick={() =>
                            onReaskCandidate(
                              buildReaskQuestion(questionText, cand.id, parsed.name),
                            )
                          }
                          className="inline-flex items-center gap-1 min-h-[34px] rounded-pill border border-st-ambiguous/45 bg-bg-1 px-3 text-xs font-bold text-st-ambiguous hover:bg-st-ambiguous/15 transition-colors cursor-pointer shrink-0"
                        >
                          <span>Tanya {cand.id}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            {answer.status === 'ambiguous' && (
              <p className="text-xs font-semibold text-st-ambiguous m-0">
                Sistem tidak memilih. Klik salah satu kandidat di atas untuk menanyakan ulang secara spesifik.
              </p>
            )}
          </div>
        )}

        {/* Sources Row (Piano Keys + scroll-link to Rule Keyboard) */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim mr-1">
            Sumber
          </span>
          {answer.sources.length > 0 ? (
            answer.sources.map((src) => (
              <span
                key={src}
                className="inline-flex items-center gap-1"
                onMouseEnter={() => {
                  if (src.startsWith('K')) onFocusRuleKey?.(src)
                }}
              >
                <SourceKeyChip sourceId={src} asOf={as_of} />
              </span>
            ))
          ) : (
            <span className="text-xs text-text-dim">Tidak ada sumber yang mencakup</span>
          )}

          {answer.sources.some((s) => s.startsWith('K')) && onFocusRuleKey && (
            <button
              type="button"
              onClick={() => {
                const firstK = answer.sources.find((s) => s.startsWith('K'))
                if (firstK) {
                  onFocusRuleKey(firstK)
                  document
                    .getElementById('rule-keyboard')
                    ?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' })
                }
              }}
              className="ml-auto text-[11px] font-semibold text-text-dim hover:text-amber transition-colors cursor-pointer min-h-[32px] px-2"
            >
              Sorot di papan tuts
            </button>
          )}
        </div>

        {/* Notes */}
        {answer.notes && (
          <div className="flex items-start gap-2 rounded-[12px] border border-line bg-bg-2/50 px-3.5 py-2.5 text-xs text-text-dim leading-relaxed">
            <Info className="w-4 h-4 text-text-dim shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{answer.notes}</span>
          </div>
        )}

        {/* Collapsible "Cara saya mencari" Trace + quiet usage line */}
        <div className="border-t border-line pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setTraceOpen((v) => !v)}
              aria-expanded={traceOpen}
              className="inline-flex items-center gap-2 min-h-[38px] text-left text-xs font-bold text-text hover:text-amber transition-colors cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
              <span>Cara saya mencari</span>
              <span className="font-mono font-semibold text-text-dim">
                ({trace.length} alat)
              </span>
              <ChevronDown
                className={cn(
                  'w-4 h-4 text-text-dim transition-transform duration-200',
                  traceOpen && 'rotate-180',
                )}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-text-dim tabular-nums">
              <span>{totalTokens.toLocaleString('id-ID')} token</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                {latencySec} dtk
              </span>
              <span className="hidden sm:inline text-text-faint">{usage.model}</span>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {traceOpen && (
              <motion.div
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="mt-3 space-y-3 rounded-[12px] border border-line bg-bg/80 p-3.5 text-xs">
                  {trace.length === 0 ? (
                    <p className="text-text-dim m-0">
                      Dijawab langsung dari konteks aturan aktif per{' '}
                      <span className="font-mono text-text">{as_of}</span> tanpa panggilan alat data.
                    </p>
                  ) : (
                    <ol className="space-y-2.5 border-l border-line-strong pl-3.5 ml-1 m-0 list-none">
                      {trace.map((step, i) => (
                        <li key={`${step.tool}-${i}`} className="relative">
                          <span
                            className="absolute -left-[18.5px] top-1.5 h-2 w-2 rounded-full bg-amber"
                            aria-hidden="true"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-amber">
                              {step.tool}
                            </span>
                            <code className="rounded bg-bg-2 px-1.5 py-0.5 font-mono text-[11px] text-text-dim break-all">
                              {JSON.stringify(step.args)}
                            </code>
                          </div>
                          <p className="mt-1 text-text-dim m-0">{step.result_summary}</p>
                        </li>
                      ))}
                    </ol>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-2.5 font-mono text-[11px] text-text-dim tabular-nums">
                    <span>Profil: {usage.profile}</span>
                    <span>Panggilan: {usage.calls}x</span>
                    <span>Masuk: {usage.tokens_in.toLocaleString('id-ID')}</span>
                    <span>Keluar: {usage.tokens_out.toLocaleString('id-ID')}</span>
                    <span>Per tanggal: {as_of}</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </Card>
    </motion.div>
  )
}
