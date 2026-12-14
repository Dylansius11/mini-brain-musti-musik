import { Split, VolumeX, GitBranch, Check } from 'lucide-react'
import type { Answer, RuleRecord } from '../../api/types'
import { RULE_TITLES } from '../../data/staticCatalog'
import { cn, formatDateId } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Pill } from '../ui/Primitives'

interface StageReadoutProps {
  rules: RuleRecord[]
  inspectedRuleId: string | null
  activeAnswer: Answer | null
  asOf: string
}

export function StageReadout({
  rules,
  inspectedRuleId,
  activeAnswer,
  asOf,
}: StageReadoutProps) {
  const activeRuleIds = (activeAnswer?.sources ?? []).filter((s) =>
    s.toUpperCase().startsWith('K'),
  )
  const fallbackId = inspectedRuleId ?? activeRuleIds[0] ?? 'K06'
  const inspectedRule =
    rules.find((r) => r.id === fallbackId) ?? rules[5] ?? rules[0]

  const mode = inspectedRuleId
    ? 'inspect'
    : activeAnswer?.status === 'conflict'
      ? 'conflict'
      : activeAnswer?.status === 'unknown'
        ? 'unknown'
        : activeAnswer?.status === 'ambiguous'
          ? 'ambiguous'
          : activeAnswer
            ? 'answered'
            : 'idle'

  // Musical staff note positions (0..4) for visual resonance
  const staffActiveSlots =
    mode === 'unknown'
      ? []
      : mode === 'conflict'
        ? [1, 3]
        : mode === 'ambiguous'
          ? [0, 2, 4]
          : [2]

  return (
    <aside
      aria-label="Pembaca aturan aktif"
      className={cn(
        'rounded-[16px] border bg-bg-1 p-5 sm:p-6 flex flex-col justify-between gap-5 min-h-[260px]',
        mode === 'conflict'
          ? 'border-st-conflict/40'
          : mode === 'ambiguous'
            ? 'border-st-ambiguous/40'
            : 'border-line-strong',
      )}
    >
      {/* Intentional 5-line musical staff header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-semibold text-text-dim">
            20 aturan · 22 murid · 5 bayar
          </span>
          {mode === 'conflict' ? (
            <Pill tone="conflict">
              <Split className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
              Konflik
            </Pill>
          ) : mode === 'unknown' ? (
            <Pill tone="dim">
              <VolumeX className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
              Hening
            </Pill>
          ) : mode === 'ambiguous' ? (
            <Pill tone="ambiguous">
              <GitBranch className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
              Ambigu
            </Pill>
          ) : mode === 'answered' ? (
            <Pill tone="amber">
              <Check className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
              Aktif
            </Pill>
          ) : (
            <Pill tone="dim">Pratinjau tuts</Pill>
          )}
        </div>

        {/* Crisp 5-line staff bar */}
        <div className="relative h-7 flex flex-col justify-between py-0.5" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((lineIdx) => (
            <div
              key={lineIdx}
              className={cn(
                'h-px w-full transition-colors duration-200',
                mode === 'unknown'
                  ? 'bg-line'
                  : mode === 'conflict'
                    ? 'bg-st-conflict/22'
                    : 'bg-line-strong',
              )}
            />
          ))}
          {staffActiveSlots.map((slot, i) => (
            <span
              key={slot}
              style={{
                left: `${22 + slot * 14}%`,
                top: `${16 + (i % 3) * 26}%`,
              }}
              className={cn(
                'absolute h-2.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-200',
                mode === 'conflict'
                  ? 'bg-st-conflict'
                  : mode === 'ambiguous'
                    ? 'bg-st-ambiguous'
                    : 'bg-amber',
              )}
            />
          ))}
        </div>
      </div>

      {/* Dynamic Body */}
      {mode === 'conflict' && activeAnswer ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {activeRuleIds.map((id) => (
              <SourceKeyChip key={id} sourceId={id} asOf={asOf} />
            ))}
            <span className="text-xs font-bold text-st-conflict">
              Dua aturan saling bertentangan
            </span>
          </div>
          <p className="text-sm text-text leading-relaxed m-0">
            Sistem menahan keputusan dan menampilkan kedua aturan secara utuh agar pemilik aturan dapat memutuskan.
          </p>
        </div>
      ) : mode === 'unknown' ? (
        <div className="space-y-2">
          <p className="text-sm font-bold text-text m-0">
            Belum ada aturan atau data yang menjawab.
          </p>
          <p className="text-sm text-text-dim leading-relaxed m-0">
            Tidak ada tuts yang menyala. Itu hasilnya, bukan error: Otak Mini memilih diam daripada mengarang harga atau kebijakan.
          </p>
        </div>
      ) : mode === 'ambiguous' && activeAnswer ? (
        <div className="space-y-3">
          <p className="text-sm font-bold text-text m-0">
            Ditemukan {activeAnswer.candidates.length} kandidat yang cocok.
          </p>
          <div className="flex flex-wrap gap-2">
            {activeAnswer.candidates.map((cand) => (
              <SourceKeyChip key={cand.id} sourceId={cand.id} asOf={asOf} />
            ))}
          </div>
          <p className="text-xs text-text-dim leading-relaxed m-0">
            Pilih salah satu kartu kandidat di bawah untuk menanyakan ulang dengan ID murid yang spesifik.
          </p>
        </div>
      ) : inspectedRule ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <SourceKeyChip sourceId={inspectedRule.id} asOf={asOf} />
              <span className="text-sm font-bold text-text">
                {RULE_TITLES[inspectedRule.id] ?? inspectedRule.source}
              </span>
            </div>
            <span className="font-mono text-[11px] text-text-dim">
              {formatDateId(inspectedRule.effective_from)}
            </span>
          </div>

          <p className="text-sm text-text-dim leading-relaxed m-0">
            {inspectedRule.text}
          </p>
        </div>
      ) : null}

      {/* Footer caption */}
      <div className="flex items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-text-dim">
        <span>
          {inspectedRuleId
            ? `${inspectedRule?.source ?? ''} · domain ${inspectedRule?.domain ?? ''}`
            : 'Tuts menyala hanya dari sumber jawaban nyata.'}
        </span>
        <span className="font-mono text-text-faint shrink-0">per {asOf}</span>
      </div>
    </aside>
  )
}
