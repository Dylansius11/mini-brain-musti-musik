import { useState } from 'react'
import {
  Check,
  HelpCircle,
  GitBranch,
  AlertTriangle,
  ChevronDown,
  GitCompareArrows,
} from 'lucide-react'
import type { PaymentMatchClass, PaymentRecord } from '../../api/types'
import { cn, formatDateId, formatRupiah } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Button, Card, Pill } from '../ui/Primitives'

const MATCH_BADGE: Record<
  PaymentMatchClass,
  { label: string; tone: 'ok' | 'amber' | 'conflict' | 'dim'; icon: typeof Check }
> = {
  confident: { label: 'Yakin', tone: 'ok', icon: Check },
  weak: { label: 'Lemah', tone: 'amber', icon: HelpCircle },
  ambiguous: { label: 'Ambigu', tone: 'conflict', icon: GitBranch },
  none: { label: 'Tidak cocok', tone: 'dim', icon: AlertTriangle },
}

interface PaymentsSectionProps {
  rows: PaymentRecord[]
  onCompareCherryTrio?: () => void
}

export function PaymentsSection({ rows, onCompareCherryTrio }: PaymentsSectionProps) {
  const [expandedId, setExpandedId] = useState<string | null>('P01')
  const p01 = rows.find((r) => r.id === 'P01')

  const toggleRow = (id: string) => {
    setExpandedId((cur) => (cur === id ? null : id))
  }

  return (
    <section aria-labelledby="payments-heading" className="space-y-6">
      {/* Linked Trio Spotlight: P01 <-> M21 Cherry Wijaya vs M08 Cherry (Q18) */}
      {p01 && p01.match === 'ambiguous' && p01.candidates.length >= 2 && (
        <Card accent="conflict" className="bg-st-conflict/[0.04] space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="conflict">
                  <GitBranch className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                  Trio Ambigu (Q18)
                </Pill>
                <span className="text-xs font-mono text-text-dim">
                  P01 · M21 · M08
                </span>
              </div>
              <h3 className="mt-2 text-base font-bold text-text m-0">
                Satu transfer Cherry, dua murid berbeda
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-text-dim m-0 max-w-[68ch]">
                Selisih skor M21 (78%) dan M08 (74%) di bawah batas 15%, jadi pembayaran P01 tidak dipasang otomatis ke salah satunya.
              </p>
            </div>

            {onCompareCherryTrio && (
              <Button variant="secondary" size="sm" onClick={onCompareCherryTrio}>
                <GitCompareArrows className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                Bandingkan M08 vs M21
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.25fr)] gap-4 items-center">
            {/* Payment Node */}
            <div className="rounded-[12px] border border-amber/40 bg-bg-1 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <SourceKeyChip sourceId={p01.id} />
                <span className="font-mono text-sm font-extrabold text-amber tabular-nums">
                  {formatRupiah(p01.amount)}
                </span>
              </div>
              <p className="text-sm font-bold text-text m-0">{p01.payer}</p>
              <p className="text-xs font-mono text-text-dim m-0">
                Berita: &ldquo;{p01.note}&rdquo; · {formatDateId(p01.date)}
              </p>
            </div>

            {/* Connector */}
            <div
              className="hidden lg:flex flex-col items-center justify-center px-1 text-st-conflict"
              aria-hidden="true"
            >
              <div className="w-8 h-px bg-st-conflict/50" />
              <span className="my-1 font-mono text-[10px] font-bold uppercase tracking-wider">
                atau
              </span>
              <div className="w-8 h-px bg-st-conflict/50" />
            </div>

            {/* Two Student Candidate Nodes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {p01.candidates.map((cand) => (
                <div
                  key={cand.student_id}
                  className="rounded-[12px] border border-st-conflict/35 bg-bg-1 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <SourceKeyChip sourceId={cand.student_id} />
                    <span className="font-mono text-xs font-bold text-st-conflict tabular-nums">
                      skor {Math.round(cand.score * 100)}%
                    </span>
                  </div>
                  <p className="text-xs font-bold text-text m-0">
                    {cand.student_id === 'M21' ? 'Cherry Wijaya (Kak Rina)' : 'Cherry (Kak Mega)'}
                  </p>
                  <ul className="m-0 pl-4 text-[11px] text-text-dim space-y-0.5">
                    {cand.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      <div>
        <h2 id="payments-heading" className="text-lg font-bold tracking-tight text-text m-0">
          Pembayaran Desember
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-text-dim m-0">
          Setiap transfer dicocokkan lewat pengirim dan berita, bukan lewat nominal. Nominal tidak pernah dipakai menebak harga paket.
        </p>
      </div>

      {/* Desktop table */}
      <Card className="hidden lg:block p-0 overflow-hidden">
        <div className="overflow-x-auto scroll-x-hint">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-bg-2/70 text-[11px] font-bold uppercase tracking-[0.06em] text-text-dim">
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Pengirim</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3">Berita</th>
                <th className="px-4 py-3">Cocok dengan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => {
                const badge = MATCH_BADGE[p.match] ?? MATCH_BADGE.none
                const BadgeIcon = badge.icon
                const isAmbiguous = p.match === 'ambiguous'
                const isExpanded = expandedId === p.id

                return (
                  <tr
                    key={p.id}
                    className={cn(
                      'transition-colors align-top',
                      isAmbiguous ? 'bg-st-conflict/[0.06]' : 'hover:bg-bg-3/40',
                    )}
                  >
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <SourceKeyChip sourceId={p.id} />
                    </td>
                    <td className="px-4 py-3.5 font-mono text-text-dim whitespace-nowrap tabular-nums">
                      {formatDateId(p.date)}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-text whitespace-nowrap">
                      {p.payer}
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-right text-text whitespace-nowrap tabular-nums">
                      {formatRupiah(p.amount)}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-text-dim">
                      {p.note || <span className="italic text-text-faint">(kosong)</span>}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Pill tone={badge.tone}>
                            <BadgeIcon className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                            {badge.label}
                          </Pill>

                          {p.candidates.map((cand) => (
                            <span
                              key={cand.student_id}
                              className="inline-flex items-center gap-1.5"
                            >
                              <SourceKeyChip sourceId={cand.student_id} />
                              <span className="font-mono text-[11px] text-text-dim tabular-nums">
                                {Math.round(cand.score * 100)}%
                              </span>
                            </span>
                          ))}

                          <button
                            type="button"
                            onClick={() => toggleRow(p.id)}
                            aria-expanded={isExpanded}
                            className="ml-auto inline-flex items-center gap-1 min-h-[32px] px-2 rounded-pill text-[11px] font-semibold text-text-dim hover:text-text hover:bg-bg-2 cursor-pointer"
                          >
                            Alasan
                            <ChevronDown
                              className={cn(
                                'w-3.5 h-3.5 transition-transform duration-150',
                                isExpanded && 'rotate-180',
                              )}
                              strokeWidth={1.75}
                            />
                          </button>
                        </div>

                        {isExpanded && p.candidates.length > 0 && (
                          <div className="rounded-[12px] border border-line bg-bg/70 p-2.5 space-y-2">
                            {p.candidates.map((cand) => (
                              <div key={cand.student_id} className="text-[11px] space-y-0.5">
                                <span className="font-mono font-bold text-amber">
                                  {cand.student_id} ({Math.round(cand.score * 100)}%)
                                </span>
                                <ul className="m-0 pl-4 text-text-dim space-y-0.5">
                                  {cand.reasons.map((r, i) => (
                                    <li key={i}>{r}</li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mobile / Tablet Cards */}
      <div className="lg:hidden space-y-3">
        {rows.map((p) => {
          const badge = MATCH_BADGE[p.match] ?? MATCH_BADGE.none
          const BadgeIcon = badge.icon
          const isAmbiguous = p.match === 'ambiguous'
          const isExpanded = expandedId === p.id

          return (
            <Card
              key={p.id}
              accent={isAmbiguous ? 'conflict' : 'none'}
              className={cn('p-4 space-y-3', isAmbiguous && 'bg-st-conflict/[0.05]')}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <SourceKeyChip sourceId={p.id} />
                  <div>
                    <p className="text-sm font-bold text-text m-0">{p.payer}</p>
                    <p className="text-[11px] font-mono text-text-dim m-0">
                      {formatDateId(p.date)}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-amber tabular-nums">
                  {formatRupiah(p.amount)}
                </span>
              </div>

              <div className="text-xs text-text-dim">
                Berita:{' '}
                <span className="font-mono text-text">
                  {p.note || '(kosong)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
                <Pill tone={badge.tone}>
                  <BadgeIcon className="w-3 h-3" strokeWidth={2} />
                  {badge.label}
                </Pill>
                {p.candidates.map((cand) => (
                  <span key={cand.student_id} className="inline-flex items-center gap-1.5">
                    <SourceKeyChip sourceId={cand.student_id} />
                    <span className="font-mono text-[11px] text-text-dim tabular-nums">
                      {Math.round(cand.score * 100)}%
                    </span>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => toggleRow(p.id)}
                  className="ml-auto text-xs font-semibold text-amber min-h-[36px] px-2 cursor-pointer"
                >
                  {isExpanded ? 'Tutup alasan' : 'Lihat alasan'}
                </button>
              </div>

              {isExpanded && (
                <div className="rounded-[12px] border border-line bg-bg/70 p-3 space-y-2 text-xs">
                  {p.candidates.map((cand) => (
                    <div key={cand.student_id}>
                      <span className="font-mono font-bold text-amber">
                        {cand.student_id} ({Math.round(cand.score * 100)}%)
                      </span>
                      <ul className="m-0 mt-1 pl-4 text-text-dim space-y-0.5">
                        {cand.reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </section>
  )
}
