import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowDown, Check, ChevronDown } from 'lucide-react'
import type { ApproveProposalResponse, ReaskedImpactItem } from '../../api/types'
import { cn, formatDateId } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { CountUp } from '../ui/CountUp'
import { Pill } from '../ui/Primitives'
import { StatusBadge } from '../ui/StatusBadge'

function extractPrimaryNumber(text: string): number | null {
  const match = text.match(/\b(\d+)\s*menit\b/i)
  return match ? Number(match[1]) : null
}

function ChangedComparisonCard({
  item,
  effectiveFrom,
}: {
  item: ReaskedImpactItem
  effectiveFrom: string
}) {
  const beforeNum = extractPrimaryNumber(item.before.answer)
  const afterNum = extractPrimaryNumber(item.after.answer)
  const hasNumericDelta =
    beforeNum !== null && afterNum !== null && beforeNum !== afterNum

  return (
    <div className="space-y-3 rounded-[16px] border border-ok/35 bg-bg/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs font-bold text-amber shrink-0">
            Q{item.question.id}
          </span>
          <p className="text-sm font-bold text-text m-0">{item.question.text}</p>
        </div>
        <Pill tone="ok">Jawaban berubah</Pill>
      </div>

      {/* Numeric count-up highlight (e.g., 20 -> 25 menit) */}
      {hasNumericDelta && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-ok/30 bg-ok/10 px-3.5 py-2 font-mono text-xs tabular-nums">
          <div className="inline-flex items-center gap-2.5 whitespace-nowrap">
            <span className="text-text-dim line-through">{beforeNum} menit</span>
            <span className="text-amber font-bold" aria-hidden="true">
              -&gt;
            </span>
            <span className="text-base font-extrabold text-ok">
              <CountUp from={beforeNum} to={afterNum} durationMs={280} /> menit
            </span>
          </div>
          <span className="sm:ml-auto text-[11px] text-text-dim whitespace-nowrap">
            berlaku {formatDateId(effectiveFrom)}
          </span>
        </div>
      )}

      {/* Stacked Before -> Vertical Amber Connector -> After */}
      <div className="flex flex-col items-stretch">
        {/* Before card */}
        <div className="rounded-[14px] border border-line bg-bg-1 p-3.5 space-y-2 opacity-80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim">
              Sebelum
            </span>
            <StatusBadge status={item.before.status} animate={false} />
          </div>
          <p className="text-sm text-text-dim leading-relaxed m-0">
            {item.before.answer}
          </p>
          {item.before.sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {item.before.sources.map((src) => (
                <SourceKeyChip key={src} sourceId={src} />
              ))}
            </div>
          )}
        </div>

        {/* Vertical amber connector */}
        <div className="flex flex-col items-center py-0.5" aria-hidden="true">
          <div className="h-3 w-[2px] bg-amber/70" />
          <div className="flex h-6 w-6 items-center justify-center rounded-full border border-amber/60 bg-bg-1 text-amber shadow-[0_0_14px_var(--amber-glow)]">
            <ArrowDown className="w-3.5 h-3.5" strokeWidth={2.25} />
          </div>
          <div className="h-3 w-[2px] bg-amber/70" />
        </div>

        {/* After card */}
        <div className="rounded-[14px] border border-ok/55 bg-ok/[0.06] p-3.5 space-y-2 shadow-[0_0_0_1px_rgba(189,235,58,0.18)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-ok">
              Sesudah disetujui
            </span>
            <div className="flex items-center gap-1.5">
              <StatusBadge status={item.after.status} animate={true} />
              {item.after.verdict && (
                <Pill tone={item.after.verdict === 'yes' ? 'ok' : 'conflict'}>
                  {item.after.verdict === 'yes' ? 'Ya' : 'Tidak'}
                </Pill>
              )}
            </div>
          </div>
          <p className="text-sm font-semibold text-text leading-relaxed m-0">
            {item.after.answer}
          </p>
          {item.after.sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {item.after.sources.map((src) => (
                <SourceKeyChip key={src} sourceId={src} asOf={effectiveFrom} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function UnchangedCollapsedRow({ item }: { item: ReaskedImpactItem }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-[12px] border border-line bg-bg-2/40 px-3.5 py-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full min-w-0 items-center justify-between gap-2 min-h-[36px] text-left cursor-pointer"
      >
        <div className="flex flex-1 min-w-0 items-center gap-2">
          <Check className="w-4 h-4 text-ok shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="font-mono text-xs font-bold text-text-dim shrink-0">
            Q{item.question.id}
          </span>
          <span className="text-xs text-text-dim truncate">{item.question.text}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-ok">tidak berubah</span>
          <ChevronDown
            className={cn(
              'w-3.5 h-3.5 text-text-dim transition-transform',
              open && 'rotate-180',
            )}
            strokeWidth={1.75}
          />
        </div>
      </button>
      {open && (
        <p className="mt-2 pt-2 border-t border-line text-xs text-text-dim leading-relaxed m-0">
          {item.after.answer}
        </p>
      )}
    </div>
  )
}

interface ApprovalImpactPanelProps {
  result: ApproveProposalResponse
}

export function ApprovalImpactPanel({ result }: ApprovalImpactPanelProps) {
  const reduceMotion = useReducedMotion()
  const changedItems = result.impact.reasked.filter((r) => r.changed)
  const unchangedItems = result.impact.reasked.filter((r) => !r.changed)

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="mt-4 space-y-3 border-t border-ok/30 pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-ok m-0">
          Dampak ke pertanyaan tim
        </p>
        <span className="font-mono text-xs text-text-dim tabular-nums">
          {result.impact.changed_ids.length} berubah · {unchangedItems.length} tetap
        </span>
      </div>

      {changedItems.map((item) => (
        <ChangedComparisonCard
          key={item.question.id}
          item={item}
          effectiveFrom={result.proposal.effective_from}
        />
      ))}

      {unchangedItems.length > 0 && (
        <div className="space-y-1.5">
          {unchangedItems.map((item) => (
            <UnchangedCollapsedRow key={item.question.id} item={item} />
          ))}
        </div>
      )}
    </motion.div>
  )
}
