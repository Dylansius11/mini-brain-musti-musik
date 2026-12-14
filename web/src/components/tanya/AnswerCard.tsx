import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  ChevronDown,
  Copy,
  Check,
  Info,
  Wrench,
  Cpu,
  Clock,
  Split,
} from 'lucide-react'
import type { AskResponse } from '../../api/types'
import { cn } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Card, Pill } from '../ui/Primitives'
import { StatusBadge } from '../ui/StatusBadge'

interface AnswerCardProps {
  response: AskResponse
  animate?: boolean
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

export function AnswerCard({ response, animate = true }: AnswerCardProps) {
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
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="w-full max-w-[760px]"
    >
      <Card
        accent={cardAccent}
        className={cn(
          'space-y-4',
          answer.status === 'unknown' && 'border-l-[3px] border-l-st-unknown',
          answer.status === 'conflict' && 'border-l-[3px] border-l-st-conflict',
          answer.status === 'ambiguous' && 'border-l-[3px] border-l-st-ambiguous',
          answer.status === 'answered' && 'border-l-[3px] border-l-amber',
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

        {/* Main Answer Copy */}
        <p className="text-[1.125rem] leading-[1.55] font-medium text-text m-0">
          {answer.answer}
        </p>

        {/* Conflict Split View */}
        {answer.status === 'conflict' && answer.positions.length >= 2 && (
          <div className="relative rounded-[16px] border border-st-conflict/30 bg-bg-2/70 p-4">
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 relative">
              {/* Vertical divider + pill on desktop */}
              <div
                aria-hidden="true"
                className="hidden sm:flex flex-col items-center justify-center absolute inset-y-0 left-1/2 -translate-x-1/2 pointer-events-none"
              >
                <div className="w-px flex-1 bg-st-conflict/30" />
                <span className="my-2 inline-flex items-center gap-1 rounded-pill border border-st-conflict/40 bg-bg-1 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-st-conflict">
                  <Split className="w-3 h-3" strokeWidth={2} />
                  bertentangan
                </span>
                <div className="w-px flex-1 bg-st-conflict/30" />
              </div>

              {answer.positions.map((pos, idx) => (
                <div
                  key={`${pos.source}-${idx}`}
                  className={cn(
                    'space-y-2.5',
                    idx === 1 && 'pt-4 border-t border-st-conflict/25 sm:pt-0 sm:border-t-0 sm:pl-4',
                    idx === 0 && 'sm:pr-4',
                  )}
                >
                  {idx === 1 && (
                    <div className="sm:hidden mb-2">
                      <span className="inline-flex items-center gap-1 rounded-pill border border-st-conflict/40 bg-bg-1 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-st-conflict">
                        <Split className="w-3 h-3" strokeWidth={2} />
                        bertentangan
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <SourceKeyChip sourceId={pos.source} asOf={as_of} />
                    <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim">
                      Posisi {idx + 1}
                    </span>
                  </div>
                  <blockquote className="m-0 text-sm text-text leading-relaxed border-l-2 border-st-conflict/45 pl-3">
                    &ldquo;{pos.says}&rdquo;
                  </blockquote>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Ambiguous Candidates Row (and near-match on unknown like Q21) */}
        {answer.candidates.length > 0 && (
          <div className="space-y-2.5">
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
                      'rounded-[14px] border p-3.5 flex flex-col justify-between gap-2.5',
                      answer.status === 'ambiguous'
                        ? 'border-st-ambiguous/35 bg-st-ambiguous/6'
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
                    {cand.detail && (
                      <p className="text-xs font-mono text-text-dim border-t border-line pt-2 m-0">
                        {cand.detail}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
            {answer.status === 'ambiguous' && (
              <p className="text-xs font-semibold text-st-ambiguous m-0">
                Sistem tidak memilih. Pastikan yang mana yang dimaksud.
              </p>
            )}
          </div>
        )}

        {/* Sources Row (Piano Keys) */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim mr-1">
            Sumber
          </span>
          {answer.sources.length > 0 ? (
            answer.sources.map((src) => (
              <SourceKeyChip key={src} sourceId={src} asOf={as_of} />
            ))
          ) : (
            <span className="text-xs text-text-dim">Tidak ada sumber yang mencakup</span>
          )}
        </div>

        {/* Notes */}
        {answer.notes && (
          <div className="flex items-start gap-2 rounded-[12px] border border-line bg-bg-2/50 px-3.5 py-2.5 text-xs text-text-dim leading-relaxed">
            <Info className="w-4 h-4 text-text-dim shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{answer.notes}</span>
          </div>
        )}

        {/* Collapsible "Cara kerja" Trace */}
        <div className="border-t border-line pt-3">
          <button
            type="button"
            onClick={() => setTraceOpen((v) => !v)}
            aria-expanded={traceOpen}
            className="flex w-full items-center justify-between gap-3 min-h-[38px] text-left text-xs text-text-dim hover:text-text transition-colors cursor-pointer"
          >
            <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-bold text-text">Cara kerja</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Wrench className="w-3.5 h-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
                {trace.length} alat
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Cpu className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                {totalTokens.toLocaleString('id-ID')} token
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                {latencySec} dtk
              </span>
              <span className="hidden sm:inline font-mono text-text-faint">
                {usage.model}
              </span>
            </span>
            <ChevronDown
              className={cn(
                'w-4 h-4 shrink-0 transition-transform duration-200',
                traceOpen && 'rotate-180',
              )}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          <AnimatePresence initial={false}>
            {traceOpen && (
              <motion.div
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="mt-3 space-y-3 rounded-[14px] border border-line bg-bg/70 p-3.5 text-xs">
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
