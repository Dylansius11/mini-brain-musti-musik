import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, AlertTriangle, Terminal, Award, Copy, Check, Equal } from 'lucide-react'
import { api, isMockMode } from '../api/client'
import type { EvalModelResult, EvalResultsData } from '../api/types'
import { STATIC_SAMPLES } from '../data/staticCatalog'
import { cn, formatDateId, formatPercent, formatRupiah, formatUsd } from '../lib/format'
import { Button, Card, Pill } from '../components/ui/Primitives'
import { CountUp } from '../components/ui/CountUp'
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

function pickWinner(
  models: EvalModelResult[],
  getValue: (m: EvalModelResult) => number,
  mode: 'high' | 'low',
): { label: string; tied: boolean; winnerProfile: string | null } {
  if (models.length < 2) {
    return { label: models[0]?.label ?? '-', tied: false, winnerProfile: models[0]?.profile ?? null }
  }
  const scored = models.map((m) => ({ m, v: getValue(m) }))
  const bestVal =
    mode === 'high'
      ? Math.max(...scored.map((s) => s.v))
      : Math.min(...scored.map((s) => s.v))
  const winners = scored.filter((s) => Math.abs(s.v - bestVal) < 1e-6)
  if (winners.length > 1) {
    return { label: 'Tidak ada pemenang (seri)', tied: true, winnerProfile: null }
  }
  return {
    label: winners[0].m.label,
    tied: false,
    winnerProfile: winners[0].m.profile,
  }
}

function ModelSwapCard() {
  return (
    <Card className="space-y-3 h-full flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-text m-0">
            Ganti model = satu baris
          </h2>
          <p className="mt-1 text-xs text-text-dim m-0">
            Nama model hanya ditulis di <code className="font-mono text-text">models.yaml</code>. Aturan, data, dan kode tidak diubah.
          </p>
        </div>
        <Pill tone="dim" className="font-mono">
          models.yaml
        </Pill>
      </div>

      <div className="overflow-x-auto rounded-[12px] border border-line bg-bg p-4 font-mono text-xs leading-relaxed">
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
  )
}

export function SkorScreen() {
  const [copiedCmd, setCopiedCmd] = useState(false)

  const evalQuery = useQuery({
    queryKey: ['eval-results'],
    queryFn: () => api.getEvalResults(),
    staleTime: 60_000,
    retry: 0,
  })

  const samplesQuery = useQuery({
    queryKey: ['samples'],
    queryFn: () => api.getSamples(),
    staleTime: 300_000,
    retry: 0,
  })

  const rawData = evalQuery.data
  const hasResults = isEvalData(rawData)
  const showMockNotice = isMockMode() || (hasResults && Boolean(rawData._mock))
  const questions =
    samplesQuery.data?.questions && samplesQuery.data.questions.length > 0
      ? samplesQuery.data.questions
      : STATIC_SAMPLES

  const evalCommand = 'uv run brain eval --profiles strong,alt,cheap --runs 3'

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(evalCommand)
      setCopiedCmd(true)
      window.setTimeout(() => setCopiedCmd(false), 1800)
    } catch {
      // clipboard blocked
    }
  }

  const openMockMode = () => {
    const url = new URL(window.location.href)
    url.searchParams.set('mock', '1')
    url.searchParams.set('tab', 'skor')
    window.location.href = url.toString()
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-[720px]">
          <h1 className="text-[2rem] font-extrabold tracking-[-0.025em] text-text m-0 leading-tight">
            Seberapa bisa dipercaya?
          </h1>
          <p className="mt-2 text-sm sm:text-base text-text-dim m-0">
            21 pertanyaan tim, kunci jawaban tertulis tangan, 3 kali jalan per model, dan penilai deterministik tanpa LLM.
          </p>
        </div>

        {hasResults && (
          <div className="font-mono text-xs text-text-dim">
            Per {formatDateId(rawData.as_of)} · Kurs Rp{rawData.usd_idr.toLocaleString('id-ID')}/USD
          </div>
        )}
      </section>

      {/* Loading Skeletons */}
      {evalQuery.isLoading && (
        <div className="space-y-5">
          <div className="h-64 rounded-[16px] border border-line bg-bg-1 animate-pulse" />
          <div className="h-64 rounded-[16px] border border-line bg-bg-1 animate-pulse" />
        </div>
      )}

      {/* Full-Width Helpful Empty State (never a stranded small box) */}
      {!evalQuery.isLoading && !hasResults && (
        <div className="space-y-6">
          <Card className="p-6 border-line-strong">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-amber/35 bg-amber/12 text-amber">
                    <Terminal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <h2 className="text-lg font-bold text-text m-0">
                    Belum ada hasil evaluasi di server.
                  </h2>
                </div>
                <p className="text-sm text-text-dim m-0">
                  Jalankan perintah evaluasi berikut di terminal untuk menghasilkan <code className="font-mono text-text">eval/results.json</code>, atau buka mode contoh untuk meninjau tampilan lengkapnya sekarang.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <pre className="flex-1 min-w-[240px] rounded-[12px] border border-line bg-bg px-4 py-3 font-mono text-xs text-amber overflow-x-auto m-0">
                    {evalCommand}
                  </pre>
                  <Button variant="secondary" size="sm" onClick={copyCommand}>
                    {copiedCmd ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-ok" strokeWidth={2} />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Salin perintah
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-[14px] border border-line bg-bg-2/50 p-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-[0.08em] text-amber m-0">
                    Apa yang diukur?
                  </p>
                  <ul className="m-0 pl-4 text-xs text-text-dim space-y-1">
                    <li>Perbandingan 2 sampai 3 profil model berdampingan</li>
                    <li>Akurasi 3 run terpisah, rata-rata, token, dan biaya per 1.000 pertanyaan</li>
                    <li>Peta lulus 21 pertanyaan + uji setelah persetujuan (Q4 &amp; Q6)</li>
                  </ul>
                </div>

                <Button variant="primary" size="sm" onClick={openMockMode} className="self-start">
                  Lihat pratinjau dengan data contoh
                </Button>
              </div>
            </div>
          </Card>

          {/* Full-width structural preview skeleton + Model Swap card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <Card className="lg:col-span-7 space-y-4 opacity-75">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
                  Pratinjau struktur tabel perbandingan
                </span>
                <span className="font-mono text-[11px] text-text-faint">
                  Terisi otomatis setelah eval selesai
                </span>
              </div>

              <div className="grid grid-cols-4 gap-3 text-xs border-b border-line pb-2.5 text-text-faint font-mono">
                <span>METRIK</span>
                <span>STRONG</span>
                <span>ALT</span>
                <span>PEMENANG</span>
              </div>
              {['Run 1 / 2 / 3', 'Rata-rata akurasi', 'Token / pertanyaan', 'Biaya / 1.000 tanya'].map(
                (label) => (
                  <div key={label} className="grid grid-cols-4 gap-3 items-center py-1">
                    <span className="text-xs text-text-dim">{label}</span>
                    <div className="h-4 rounded bg-bg-2" />
                    <div className="h-4 rounded bg-bg-2" />
                    <div className="h-4 w-20 rounded-pill bg-bg-2" />
                  </div>
                ),
              )}

              <div className="pt-2 border-t border-line space-y-2">
                <span className="text-[11px] font-mono text-text-faint">
                  Peta 21 pertanyaan (Q01 - Q21)
                </span>
                <div className="grid grid-cols-21 gap-1">
                  {Array.from({ length: 21 }).map((_, idx) => (
                    <div key={idx} className="h-5 rounded-[4px] bg-bg-2 border border-line" />
                  ))}
                </div>
              </div>
            </Card>

            <div className="lg:col-span-5">
              <ModelSwapCard />
            </div>
          </div>
        </div>
      )}

      {/* Main Side-by-Side Comparison Results */}
      {hasResults && (() => {
        const models = rawData.models
        const equalRuns = new Set(models.map((m) => m.runs.length)).size === 1
        const meanWinner = equalRuns
          ? pickWinner(models, (m) => m.mean_accuracy, 'high')
          : { label: 'Belum setara: jumlah run berbeda', tied: true, winnerProfile: null }
        const costWinner = pickWinner(models, (m) => m.cost_idr_per_1000, 'low')
        const tokenWinner = pickWinner(
          models,
          (m) => m.tokens_per_question.in + m.tokens_per_question.out,
          'low',
        )
        const runWinners = [0, 1, 2].map((runIdx) =>
          pickWinner(models, (m) => m.runs[runIdx]?.accuracy ?? -1, 'high'),
        )

        return (
          <>
            {/* Hero Side-by-Side Model Cards (1 column per model, crystal clear single cost figure) */}
            <div
              className={cn(
                'grid grid-cols-1 gap-4',
                models.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3',
              )}
            >
              {models.map((m) => {
                const isBestAccuracy = meanWinner.winnerProfile === m.profile
                return (
                  <Card
                    key={m.profile}
                    accent={isBestAccuracy ? 'amber' : 'none'}
                    className={cn(
                      'p-5 space-y-4',
                      isBestAccuracy && 'bg-amber/[0.04]',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-lg font-extrabold text-text m-0">{m.label}</h2>
                          {isBestAccuracy && (
                            <Pill tone="amber" className="text-[11px]">
                              <Award className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                              Akurasi tertinggi
                            </Pill>
                          )}
                        </div>
                        <span className="block mt-0.5 font-mono text-xs text-text-dim">
                          {m.model} · profil {m.profile}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-2 border-t border-line">
                      <div>
                        <span className="block text-[11px] font-semibold text-text-dim">
                          Rata-rata {m.runs.length} dari {rawData.runs_per_model} run
                          {m.runs.length < rawData.runs_per_model && (
                            <span className="ml-1.5 text-amber">belum lengkap</span>
                          )}
                        </span>
                        <span className="block mt-0.5 font-mono text-3xl font-extrabold text-amber tabular-nums">
                          <CountUp
                            from={0}
                            to={m.mean_accuracy * 100}
                            format={(v) => `${v.toFixed(1).replace('.', ',')}%`}
                          />
                        </span>
                      </div>

                      <div className="text-right">
                        <span className="block text-[11px] font-semibold text-text-dim">
                          Biaya / 1.000 tanya
                        </span>
                        <span className="block mt-0.5 font-mono text-2xl sm:text-3xl font-extrabold text-text tabular-nums">
                          <CountUp
                            from={0}
                            to={m.cost_idr_per_1000}
                            format={(v) => formatRupiah(v)}
                          />
                        </span>
                        <span className="block font-mono text-xs text-text-dim tabular-nums">
                          {formatUsd(m.cost_usd_per_1000)}
                        </span>
                      </div>
                    </div>
                  </Card>
                )
              })}
            </div>

            {/* Side-by-Side Comparison Matrix with Honest Winner per Metric */}
            <Card className="p-0 overflow-hidden">
              {showMockNotice && (
                <div
                  role="status"
                  className="flex items-center gap-2 border-b border-amber/30 bg-amber/10 px-5 py-2.5 text-xs font-semibold text-amber"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Data contoh, bukan hasil nyata</span>
                </div>
              )}

              <div className="overflow-x-auto scroll-x-hint">
                <table className="w-full border-collapse text-left text-xs min-w-[680px]">
                  <thead>
                    <tr className="border-b border-line bg-bg-2/60 text-[11px] font-bold uppercase tracking-[0.06em] text-text-dim">
                      <th className="px-5 py-3.5 w-[220px]">Metrik perbandingan</th>
                      {models.map((m) => (
                        <th key={m.profile} className="px-4 py-3.5 text-text">
                          {m.label}
                          <span className="block font-mono font-normal text-[10px] text-text-faint normal-case">
                            {m.model}
                          </span>
                        </th>
                      ))}
                      <th className="px-5 py-3.5 text-right">Pemenang metrik</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {/* Run 1, 2, 3 */}
                    {[0, 1, 2].map((runIdx) => {
                      const w = runWinners[runIdx]
                      return (
                        <tr key={`run-${runIdx}`} className="hover:bg-bg-3/35 transition-colors">
                          <td className="px-5 py-3.5 font-semibold text-text-dim">
                            Run {runIdx + 1} (21 pertanyaan)
                          </td>
                          {models.map((m) => {
                            const run = m.runs[runIdx]
                            const pct = run ? Math.round((run.correct / run.total) * 100) : 0
                            const isWin = !w.tied && w.winnerProfile === m.profile
                            return (
                              <td key={m.profile} className="px-4 py-3.5">
                                {run ? (
                                  <div className="max-w-[160px] space-y-1.5">
                                    <div className="flex items-baseline justify-between font-mono tabular-nums">
                                      <span
                                        className={cn(
                                          'font-bold',
                                          isWin ? 'text-amber' : 'text-text',
                                        )}
                                      >
                                        {run.correct}/{run.total}
                                      </span>
                                      <span className="text-[11px] text-text-dim">{pct}%</span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-bg-3 overflow-hidden">
                                      <div
                                        style={{ width: `${pct}%` }}
                                        className={cn(
                                          'h-full rounded-full',
                                          isWin ? 'bg-amber' : 'bg-text-dim',
                                        )}
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-text-faint">-</span>
                                )}
                              </td>
                            )
                          })}
                          <td className="px-5 py-3.5 text-right">
                            {w.tied ? (
                              <Pill tone="dim" className="text-[11px]">
                                <Equal className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                                {w.label}
                              </Pill>
                            ) : (
                              <Pill tone="amber" className="text-[11px]">
                                {w.label}
                              </Pill>
                            )}
                          </td>
                        </tr>
                      )
                    })}

                    {/* Mean accuracy */}
                    <tr className="bg-amber/[0.03]">
                      <td className="px-5 py-3.5 font-bold text-text">Rata-rata akurasi</td>
                      {models.map((m) => (
                        <td
                          key={m.profile}
                          className={cn(
                            'px-4 py-3.5 font-mono text-sm font-extrabold tabular-nums',
                            !meanWinner.tied && meanWinner.winnerProfile === m.profile
                              ? 'text-amber'
                              : 'text-text',
                          )}
                        >
                          {formatPercent(m.mean_accuracy)}
                        </td>
                      ))}
                      <td className="px-5 py-3.5 text-right">
                        <Pill tone={meanWinner.tied ? 'dim' : 'amber'} className="text-[11px]">
                          {meanWinner.label}
                        </Pill>
                      </td>
                    </tr>

                    {/* Tokens per question */}
                    <tr className="hover:bg-bg-3/35 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-text-dim">
                        Token / pertanyaan (masuk + keluar)
                      </td>
                      {models.map((m) => {
                        const total = m.tokens_per_question.in + m.tokens_per_question.out
                        return (
                          <td key={m.profile} className="px-4 py-3.5 font-mono tabular-nums">
                            <span className="font-bold text-text">
                              {total.toLocaleString('id-ID')}
                            </span>
                            <span className="block text-[11px] text-text-faint">
                              {m.tokens_per_question.in.toLocaleString('id-ID')} in ·{' '}
                              {m.tokens_per_question.out.toLocaleString('id-ID')} out
                            </span>
                          </td>
                        )
                      })}
                      <td className="px-5 py-3.5 text-right">
                        <Pill tone={tokenWinner.tied ? 'dim' : 'ok'} className="text-[11px]">
                          {tokenWinner.tied ? tokenWinner.label : `Lebih hemat: ${tokenWinner.label}`}
                        </Pill>
                      </td>
                    </tr>

                    {/* Cost per 1,000 */}
                    <tr className="hover:bg-bg-3/35 transition-colors">
                      <td className="px-5 py-3.5 font-bold text-text">
                        Biaya per 1.000 pertanyaan
                      </td>
                      {models.map((m) => (
                        <td key={m.profile} className="px-4 py-3.5 font-mono tabular-nums">
                          <span className="text-sm font-extrabold text-text">
                            {formatRupiah(m.cost_idr_per_1000)}
                          </span>
                          <span className="ml-2 text-xs text-text-dim">
                            ({formatUsd(m.cost_usd_per_1000)})
                          </span>
                        </td>
                      ))}
                      <td className="px-5 py-3.5 text-right">
                        <Pill tone={costWinner.tied ? 'dim' : 'ok'} className="text-[11px]">
                          {costWinner.tied ? costWinner.label : `Termurah: ${costWinner.label}`}
                        </Pill>
                      </td>
                    </tr>

                    {/* After approval */}
                    <tr className="hover:bg-bg-3/35 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-text-dim">
                        Setelah persetujuan 12 Des
                      </td>
                      {models.map((m) => {
                        const aa = m.after_approval
                        return (
                          <td key={m.profile} className="px-4 py-3.5">
                            {aa ? (
                              <span className="inline-flex items-center gap-1.5 text-text">
                                <CheckCircle2
                                  className={cn(
                                    'w-3.5 h-3.5 shrink-0',
                                    aa.ok ? 'text-ok' : 'text-st-conflict',
                                  )}
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                                {formatChangedSummary(aa.changed)}
                              </span>
                            ) : (
                              <span className="text-text-faint">Belum diuji</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="px-5 py-3.5 text-right">
                        <Pill tone="dim" className="text-[11px]">
                          {models.every((m) => m.after_approval?.ok)
                            ? 'Tidak ada pemenang (seri)'
                            : 'Cek per model'}
                        </Pill>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="border-t border-line bg-bg-2/40 px-5 py-3 text-xs text-text-dim">
                Harga resmi Groq. Pemakaian nyata gratis.
              </div>
            </Card>

            {/* Aligned 21-Question Heatmap */}
            <EvalHeatmap models={models} questions={questions} />

            {/* Ganti model = satu baris */}
            <ModelSwapCard />
          </>
        )
      })()}
    </div>
  )
}
