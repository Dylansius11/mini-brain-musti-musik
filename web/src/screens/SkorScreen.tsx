import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, AlertTriangle, Terminal, Award } from 'lucide-react'
import { api, isMockMode } from '../api/client'
import type { EvalResultsData } from '../api/types'
import { cn, formatDateId, formatPercent, formatRupiah, formatUsd } from '../lib/format'
import { Card, Pill } from '../components/ui/Primitives'
import { EvalHeatmap } from '../components/skor/EvalHeatmap'

function isEvalData(
  data: EvalResultsData | { results: null } | undefined,
): data is EvalResultsData {
  return Boolean(data && 'models' in data && Array.isArray(data.models) && data.models.length > 0)
}

function formatChangedSummary(changed: number[]): string {
  if (changed.length === 0) return 'Belum ada pertanyaan yang berubah'
  const names = changed.map((n) => `Q${n}`)
  const joined =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} dan ${names[names.length - 1]}`
  const unchangedCount = Math.max(0, 21 - changed.length)
  return `${joined} berubah, ${unchangedCount} lainnya tetap`
}

export function SkorScreen() {
  const evalQuery = useQuery({
    queryKey: ['eval-results'],
    queryFn: () => api.getEvalResults(),
    staleTime: 60_000,
  })

  const samplesQuery = useQuery({
    queryKey: ['samples'],
    queryFn: () => api.getSamples(),
    staleTime: 300_000,
  })

  const rawData = evalQuery.data
  const hasResults = isEvalData(rawData)
  const showMockNotice = isMockMode() || (hasResults && Boolean(rawData._mock))

  const bestMean = hasResults
    ? Math.max(...rawData.models.map((m) => m.mean_accuracy))
    : 0

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="max-w-[760px]">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-amber m-0">
          Evaluasi & Biaya
        </p>
        <h1 className="mt-1 text-[2rem] font-extrabold tracking-tight text-text m-0">
          Seberapa bisa dipercaya?
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-text-dim m-0">
          21 pertanyaan tim, kunci jawaban tertulis tangan, 3 kali jalan per model, dan penilai deterministik tanpa LLM.
        </p>
      </section>

      {/* Loading Skeletons */}
      {evalQuery.isLoading && (
        <div className="space-y-5">
          <div className="h-56 rounded-card border border-line bg-bg-1 animate-pulse" />
          <div className="h-64 rounded-card border border-line bg-bg-1 animate-pulse" />
          <div className="h-32 rounded-card border border-line bg-bg-1 animate-pulse" />
        </div>
      )}

      {/* Empty state if results is null */}
      {!evalQuery.isLoading && !hasResults && (
        <Card className="p-8 space-y-3 max-w-[680px]">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line-strong bg-bg-2 text-amber">
            <Terminal className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-text m-0">Belum ada hasil evaluasi.</h2>
          <p className="text-sm text-text-dim m-0">
            Jalankan perintah berikut di terminal untuk mengukur semua profil model:
          </p>
          <pre className="rounded-[12px] border border-line bg-bg p-3.5 font-mono text-xs text-amber overflow-x-auto m-0">
            uv run brain eval
          </pre>
        </Card>
      )}

      {/* Main Results */}
      {hasResults && (
        <>
          {/* Main Deliverable Table */}
          <Card className="p-0 overflow-hidden">
            {showMockNotice && (
              <div
                role="status"
                className="flex items-center gap-2 border-b border-amber/30 bg-amber/12 px-5 py-2.5 text-xs font-semibold text-amber"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Data contoh, bukan hasil nyata</span>
              </div>
            )}

            <div className="px-5 pt-5 pb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-text m-0">
                Perbandingan Model (3 kali jalan)
              </h2>
              <span className="font-mono text-xs text-text-dim">
                Per tanggal {formatDateId(rawData.as_of)} · Kurs Rp
                {rawData.usd_idr.toLocaleString('id-ID')}/USD
              </span>
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto scroll-x-hint">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-y border-line bg-bg-2/60 text-[11px] font-bold uppercase tracking-[0.06em] text-text-dim">
                    <th className="px-5 py-3">Model</th>
                    <th className="px-4 py-3">Run 1</th>
                    <th className="px-4 py-3">Run 2</th>
                    <th className="px-4 py-3">Run 3</th>
                    <th className="px-4 py-3">Rata-rata</th>
                    <th className="px-5 py-3 text-right">Biaya per 1.000 pertanyaan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rawData.models.map((m) => {
                    const isBest = m.mean_accuracy === bestMean
                    return (
                      <tr
                        key={m.profile}
                        className={cn(
                          'transition-colors',
                          isBest
                            ? 'bg-amber/[0.05] border-l-[3px] border-l-amber'
                            : 'hover:bg-bg-3/40',
                        )}
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-text">{m.label}</span>
                            {isBest && (
                              <Pill tone="amber" className="text-[11px]">
                                <Award className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                                Terbaik
                              </Pill>
                            )}
                          </div>
                          <span className="block mt-0.5 font-mono text-[11px] text-text-dim">
                            {m.model} · profil <span className="text-text">{m.profile}</span>
                          </span>
                        </td>

                        {[0, 1, 2].map((idx) => {
                          const run = m.runs[idx]
                          if (!run) {
                            return (
                              <td key={idx} className="px-4 py-4 font-mono text-xs text-text-faint">
                                -
                              </td>
                            )
                          }
                          const pct = Math.round((run.correct / run.total) * 100)
                          return (
                            <td key={idx} className="px-4 py-4">
                              <div className="w-24 space-y-1.5">
                                <div className="flex items-baseline justify-between font-mono text-xs tabular-nums">
                                  <span className="font-bold text-text">
                                    {run.correct}/{run.total}
                                  </span>
                                  <span className="text-[11px] text-text-dim">{pct}%</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-bg-3 overflow-hidden">
                                  <div
                                    style={{ width: `${pct}%` }}
                                    className={cn(
                                      'h-full rounded-full',
                                      isBest ? 'bg-amber' : 'bg-text-dim',
                                    )}
                                  />
                                </div>
                              </div>
                            </td>
                          )
                        })}

                        <td className="px-4 py-4">
                          <span
                            className={cn(
                              'font-mono text-lg font-extrabold tabular-nums',
                              isBest ? 'text-amber' : 'text-text',
                            )}
                          >
                            {formatPercent(m.mean_accuracy)}
                          </span>
                          <span className="block font-mono text-[11px] text-text-dim tabular-nums">
                            ~{(m.tokens_per_question.in + m.tokens_per_question.out).toLocaleString('id-ID')} tok/tanya
                          </span>
                        </td>

                        <td className="px-5 py-4 text-right">
                          <span className="block font-mono text-lg font-extrabold text-text tabular-nums">
                            {formatRupiah(m.cost_idr_per_1000)}
                          </span>
                          <span className="block font-mono text-xs text-text-dim tabular-nums">
                            {formatUsd(m.cost_usd_per_1000)}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards */}
            <div className="md:hidden divide-y divide-line border-t border-line">
              {rawData.models.map((m) => {
                const isBest = m.mean_accuracy === bestMean
                return (
                  <div
                    key={m.profile}
                    className={cn(
                      'p-4 space-y-3',
                      isBest && 'bg-amber/[0.05] border-l-[3px] border-l-amber',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-text">{m.label}</span>
                          {isBest && <Pill tone="amber">Terbaik</Pill>}
                        </div>
                        <span className="block mt-0.5 font-mono text-[11px] text-text-dim">
                          {m.model}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block font-mono text-lg font-extrabold text-amber tabular-nums">
                          {formatPercent(m.mean_accuracy)}
                        </span>
                        <span className="block text-[11px] text-text-dim">rata-rata</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {m.runs.map((run) => {
                        const pct = Math.round((run.correct / run.total) * 100)
                        return (
                          <div
                            key={run.run}
                            className="rounded-[10px] border border-line bg-bg-2/70 p-2 space-y-1"
                          >
                            <span className="block text-[10px] font-bold uppercase text-text-dim">
                              Run {run.run}
                            </span>
                            <span className="block font-mono text-xs font-bold text-text tabular-nums">
                              {run.correct}/{run.total}
                            </span>
                            <div className="h-1 w-full rounded-full bg-bg-3 overflow-hidden">
                              <div
                                style={{ width: `${pct}%` }}
                                className={isBest ? 'h-full bg-amber' : 'h-full bg-text-dim'}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <div className="flex items-baseline justify-between pt-2 border-t border-line">
                      <span className="text-xs text-text-dim">Biaya per 1.000 pertanyaan</span>
                      <div className="text-right font-mono tabular-nums">
                        <span className="text-base font-extrabold text-text">
                          {formatRupiah(m.cost_idr_per_1000)}
                        </span>
                        <span className="ml-2 text-xs text-text-dim">
                          ({formatUsd(m.cost_usd_per_1000)})
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="border-t border-line bg-bg-2/40 px-5 py-3 text-xs text-text-dim">
              Harga resmi Groq. Pemakaian nyata gratis.
            </div>
          </Card>

          {/* Heatmap */}
          <EvalHeatmap
            models={rawData.models}
            questions={samplesQuery.data?.questions ?? []}
          />

          {/* After-approval strip */}
          <Card className="space-y-3">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-amber m-0">
                Setelah persetujuan 12 Des (per 15 Des 2026)
              </h2>
              <p className="mt-1 text-sm text-text-dim m-0">
                Memastikan hanya pertanyaan yang terkait aturan baru yang berubah jawabannya.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {rawData.models.map((m) => {
                const aa = m.after_approval
                return (
                  <div
                    key={m.profile}
                    className="flex items-start justify-between gap-3 rounded-[14px] border border-line bg-bg-2/60 p-3.5"
                  >
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-text block">{m.label}</span>
                      <span className="text-xs text-text-dim block">
                        {aa
                          ? formatChangedSummary(aa.changed)
                          : 'Belum diuji dengan --after-approval'}
                      </span>
                    </div>
                    {aa && (
                      <Pill tone={aa.ok ? 'ok' : 'conflict'} className="shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                        {aa.ok ? 'Sesuai' : 'Meleset'}
                      </Pill>
                    )}
                  </div>
                )
              })}
            </div>
          </Card>

          {/* Ganti model = satu baris */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-text m-0">
                  Ganti model = satu baris
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm text-text-dim m-0">
                  Nama model hanya ditulis di <code className="font-mono text-text">models.yaml</code>. Aturan, data, dan kode aplikasi tidak perlu diubah.
                </p>
              </div>
              <Pill tone="dim" className="font-mono">
                models.yaml
              </Pill>
            </div>

            <div className="overflow-x-auto rounded-[14px] border border-line bg-bg p-4 font-mono text-xs leading-relaxed">
              <div className="text-text-faint">profiles:</div>
              <div className="text-text-faint pl-4">strong:</div>
              <div className="text-text-faint pl-8">label: GPT-OSS 120B</div>
              <div className="bg-st-conflict/12 text-st-conflict pl-4 pr-2 py-0.5 rounded mt-1">
                - {'    '}model: openai/gpt-oss-120b
              </div>
              <div className="bg-ok/12 text-ok pl-4 pr-2 py-0.5 rounded mt-0.5">
                + {'    '}model: qwen/qwen3.8-27b
              </div>
              <div className="text-text-faint pl-8 mt-1">temperature: 0.2</div>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
