import { useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Check, X, AlertCircle, Filter } from 'lucide-react'
import type { EvalModelResult, SampleQuestion } from '../../api/types'
import { cn } from '../../lib/format'
import { Card, Pill } from '../ui/Primitives'
import { Tooltip } from '../ui/Overlay'

interface EvalHeatmapProps {
  models: EvalModelResult[]
  questions: SampleQuestion[]
}

export function EvalHeatmap({ models, questions }: EvalHeatmapProps) {
  const [selectedQId, setSelectedQId] = useState<number | null>(6)
  const [diffOnly, setDiffOnly] = useState(false)
  const reduceMotion = useReducedMotion()

  const questionIds = useMemo(() => {
    const firstRun = models[0]?.runs[0]?.per_question ?? []
    if (firstRun.length > 0) return firstRun.map((q) => q.id)
    return Array.from({ length: 21 }, (_, i) => i + 1)
  }, [models])

  const rows = useMemo(() => {
    return models.flatMap((m) =>
      m.runs.map((r) => ({
        key: `${m.profile}-r${r.run}`,
        modelLabel: m.label,
        profile: m.profile,
        run: r.run,
        correct: r.correct,
        total: r.total,
        byQuestion: Object.fromEntries(r.per_question.map((q) => [q.id, q])),
      })),
    )
  }, [models])

  const failRates = useMemo(() => {
    const rates: Record<number, { failed: number; total: number; differs: boolean }> = {}
    for (const qId of questionIds) {
      let failed = 0
      let total = 0
      const passValues = new Set<boolean>()
      for (const row of rows) {
        const entry = row.byQuestion[qId]
        if (entry) {
          total++
          passValues.add(entry.pass)
          if (!entry.pass) failed++
        }
      }
      rates[qId] = { failed, total, differs: passValues.size > 1 }
    }
    return rates
  }, [questionIds, rows])

  const visibleQuestionIds = diffOnly
    ? questionIds.filter((qId) => failRates[qId]?.differs || (failRates[qId]?.failed ?? 0) > 0)
    : questionIds

  const selectedQuestion = questions.find((q) => q.id === selectedQId)

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-text m-0">
            Peta Lulus 21 Pertanyaan (Selaras Antar Model)
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-text-dim m-0">
            Klik nomor kolom untuk melihat isi pertanyaan dan cek yang gagal. Baris model disejajarkan agar perbedaan langsung terlihat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-text-dim">
          <button
            type="button"
            onClick={() => setDiffOnly((v) => !v)}
            aria-pressed={diffOnly}
            className={cn(
              'inline-flex items-center gap-1.5 min-h-[34px] rounded-pill border px-3 text-xs font-semibold transition-colors cursor-pointer',
              diffOnly
                ? 'border-amber/55 bg-amber/15 text-amber'
                : 'border-line-strong bg-bg-2 text-text-dim hover:text-text',
            )}
          >
            <Filter className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            Hanya yang gagal / berbeda
          </button>

          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[4px] bg-ok/40 border border-ok/50" aria-hidden="true" />
            Lulus
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[4px] bg-st-conflict/75 border border-st-conflict" aria-hidden="true" />
            Gagal
          </span>
        </div>
      </div>

      {/* Scrollable Heatmap Grid with diagonal wave reveal */}
      <div className="overflow-x-auto scroll-x-hint pb-2">
        <div style={{ minWidth: diffOnly ? '420px' : '760px' }}>
          <div
            style={{
              gridTemplateColumns: `185px repeat(${visibleQuestionIds.length}, minmax(26px, 1fr))`,
            }}
            className="grid gap-1 items-center mb-2"
          >
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim">
              Model · Run
            </span>
            {visibleQuestionIds.map((qId) => {
              const rate = failRates[qId]
              const isConsistentlyFailing =
                rate && rate.total > 0 && rate.failed / rate.total >= 0.5
              const isSelected = selectedQId === qId

              return (
                <button
                  key={qId}
                  type="button"
                  onClick={() => setSelectedQId(qId)}
                  aria-label={`Lihat detail pertanyaan ${qId}`}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex flex-col items-center justify-center min-h-[34px] rounded-[6px] font-mono text-[11px] font-bold transition-colors cursor-pointer tabular-nums',
                    isSelected
                      ? 'bg-amber text-ink'
                      : isConsistentlyFailing
                        ? 'bg-st-conflict/18 text-st-conflict hover:bg-st-conflict/30'
                        : rate?.differs
                          ? 'bg-amber/12 text-amber hover:bg-amber/22'
                          : 'text-text-dim hover:bg-bg-2 hover:text-text',
                  )}
                >
                  <span>{qId}</span>
                </button>
              )
            })}
          </div>

          <div className="space-y-1.5">
            {rows.map((row, rIdx) => {
              const prevProfile = rIdx > 0 ? rows[rIdx - 1].profile : row.profile
              const isNewModel = rIdx > 0 && prevProfile !== row.profile

              return (
                <div
                  key={row.key}
                  style={{
                    gridTemplateColumns: `185px repeat(${visibleQuestionIds.length}, minmax(26px, 1fr))`,
                  }}
                  className={cn(
                    'grid gap-1 items-center',
                    isNewModel && 'pt-2 border-t border-line',
                  )}
                >
                  <div className="flex items-center justify-between pr-3 text-xs">
                    <span className="font-semibold text-text truncate">
                      {row.run === 1 ? row.modelLabel : ''}
                    </span>
                    <span className="font-mono text-[11px] text-text-dim shrink-0 tabular-nums">
                      R{row.run} ({row.correct}/{row.total})
                    </span>
                  </div>

                  {visibleQuestionIds.map((qId, cIdx) => {
                    const cell = row.byQuestion[qId]
                    const passed = cell?.pass ?? false
                    const failedChecks = cell?.failed?.join(', ') || 'cek tidak lolos'
                    const isSelected = selectedQId === qId

                    return (
                      <Tooltip
                        key={qId}
                        content={
                          passed
                            ? `Q${qId} (${row.modelLabel} R${row.run}): Lulus`
                            : `Q${qId} (${row.modelLabel} R${row.run}): Gagal pada ${failedChecks}`
                        }
                      >
                        <motion.button
                          type="button"
                          onClick={() => setSelectedQId(qId)}
                          initial={reduceMotion ? false : { opacity: 0, scale: 0.88 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={
                            reduceMotion
                              ? { duration: 0.01 }
                              : {
                                  duration: 0.2,
                                  delay: Math.min(0.45, (rIdx + cIdx) * 0.016),
                                  ease: [0.22, 1, 0.36, 1],
                                }
                          }
                          aria-label={`Q${qId} ${row.modelLabel} Run ${row.run}: ${passed ? 'Lulus' : `Gagal pada ${failedChecks}`}`}
                          className={cn(
                            'h-7 w-full rounded-[5px] border flex items-center justify-center transition-transform active:scale-95 cursor-pointer',
                            passed
                              ? 'bg-ok/28 border-ok/40 text-ok'
                              : 'bg-st-conflict/70 border-st-conflict text-ink',
                            isSelected && 'ring-2 ring-amber ring-offset-1 ring-offset-bg-1',
                          )}
                        >
                          {passed ? (
                            <Check className="w-3 h-3 opacity-80" strokeWidth={2.5} aria-hidden="true" />
                          ) : (
                            <X className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />
                          )}
                        </motion.button>
                      </Tooltip>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Selected Column Detail */}
      {selectedQId !== null && (
        <div className="rounded-[12px] border border-line-strong bg-bg-2/70 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Pill tone="amber" className="font-mono">
                Q{selectedQId}
              </Pill>
              <span className="text-xs font-semibold text-text-dim">
                {selectedQId <= 15 ? 'Kelompok Aturan' : 'Kelompok Data'}
              </span>
            </div>

            {failRates[selectedQId] && (
              <span className="font-mono text-xs text-text-dim tabular-nums">
                Lulus {failRates[selectedQId].total - failRates[selectedQId].failed} dari{' '}
                {failRates[selectedQId].total} kali jalan
              </span>
            )}
          </div>

          <p className="text-sm font-bold text-text m-0">
            {selectedQuestion?.text ?? `Pertanyaan #${selectedQId}`}
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            {rows.map((row) => {
              const cell = row.byQuestion[selectedQId]
              if (!cell) return null
              return (
                <span
                  key={row.key}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-0.5 text-[11px] font-mono',
                    cell.pass
                      ? 'border-ok/35 bg-ok/10 text-ok'
                      : 'border-st-conflict/45 bg-st-conflict/14 text-st-conflict',
                  )}
                >
                  {cell.pass ? (
                    <Check className="w-3 h-3" strokeWidth={2} />
                  ) : (
                    <AlertCircle className="w-3 h-3" strokeWidth={2} />
                  )}
                  {row.modelLabel} R{row.run}
                  {!cell.pass && cell.failed.length > 0 && ` (${cell.failed.join(', ')})`}
                </span>
              )
            })}
          </div>
        </div>
      )}
    </Card>
  )
}
