import { useMemo, useState } from 'react'
import { Check, X, AlertCircle } from 'lucide-react'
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

  const questionIds = useMemo(() => {
    const firstRun = models[0]?.runs[0]?.per_question ?? []
    if (firstRun.length > 0) return firstRun.map((q) => q.id)
    return Array.from({ length: 21 }, (_, i) => i + 1)
  }, [models])

  // Flatten rows: models x runs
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

  // Identify consistently failing questions (>= 50% failed across all runs)
  const failRates = useMemo(() => {
    const rates: Record<number, { failed: number; total: number }> = {}
    for (const qId of questionIds) {
      let failed = 0
      let total = 0
      for (const row of rows) {
        const entry = row.byQuestion[qId]
        if (entry) {
          total++
          if (!entry.pass) failed++
        }
      }
      rates[qId] = { failed, total }
    }
    return rates
  }, [questionIds, rows])

  const selectedQuestion = questions.find((q) => q.id === selectedQId)

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[1.375rem] font-bold tracking-tight text-text m-0">
            Peta Lulus per Pertanyaan
          </h2>
          <p className="mt-1 text-sm text-text-dim m-0">
            Klik nomor kolom untuk melihat isi pertanyaan dan cek yang gagal. Kolom bertanda merah paling sering gagal.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs text-text-dim">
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

      {/* Scrollable Heatmap Grid */}
      <div className="overflow-x-auto scroll-x-hint pb-2">
        <div className="min-w-[740px]">
          {/* Column headers */}
          <div className="grid grid-cols-[175px_repeat(21,minmax(24px,1fr))] gap-1 items-center mb-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim">
              Model · Run
            </span>
            {questionIds.map((qId) => {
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
                        : 'text-text-dim hover:bg-bg-2 hover:text-text',
                  )}
                >
                  <span>{qId}</span>
                </button>
              )
            })}
          </div>

          {/* Rows */}
          <div className="space-y-1.5">
            {rows.map((row, rIdx) => {
              const prevProfile = rIdx > 0 ? rows[rIdx - 1].profile : row.profile
              const isNewModel = rIdx > 0 && prevProfile !== row.profile

              return (
                <div
                  key={row.key}
                  className={cn(
                    'grid grid-cols-[175px_repeat(21,minmax(24px,1fr))] gap-1 items-center',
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

                  {questionIds.map((qId) => {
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
                        <button
                          type="button"
                          onClick={() => setSelectedQId(qId)}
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
                        </button>
                      </Tooltip>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <p className="text-[11px] text-text-faint md:hidden m-0">
        Geser peta ke kanan untuk melihat seluruh 21 kolom pertanyaan.
      </p>

      {/* Selected Column Detail */}
      {selectedQId !== null && (
        <div className="rounded-[14px] border border-line-strong bg-bg-2/70 p-4 space-y-2.5">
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
