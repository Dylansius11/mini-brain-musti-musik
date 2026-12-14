import { useMemo } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import type { StudentRecord } from '../../api/types'
import { cn } from '../../lib/format'
import { Card } from '../ui/Primitives'
import { FLAG_META, isPhoneChanged, isStatusChanged } from './StudentsSection'

const TONE_TEXT = {
  conflict: 'text-st-conflict',
  amber: 'text-amber',
  ambiguous: 'text-st-ambiguous',
} as const

/** What the deterministic cleaner did to the raw table, counted from the rows themselves. */
export function CleaningReport({ rows }: { rows: StudentRecord[] }) {
  const reduce = useReducedMotion()

  const fixes = useMemo(
    () => [
      { label: 'Nomor HP diseragamkan', hint: '+62, spasi, strip jadi satu bentuk', n: rows.filter((r) => isPhoneChanged(r.raw.phone, r.phone_masked)).length },
      { label: 'Ejaan guru disatukan', hint: 'rina s, Rina S., kak rina jadi Kak Rina', n: rows.filter((r) => r.raw.teacher !== r.teacher).length },
      { label: 'Status dirapikan', hint: 'AKTIF, aktif, cuti jadi satu istilah', n: rows.filter((r) => isStatusChanged(r.raw.status, r.status)).length },
      { label: 'Tanggal ke ISO', hint: 'DD/MM/YYYY jadi YYYY-MM-DD', n: rows.filter((r) => r.raw.join !== r.join).length },
    ],
    [rows],
  )

  const flags = useMemo(() => {
    const tally = new Map<string, number>()
    rows.forEach((r) => r.flags.forEach((f) => tally.set(f, (tally.get(f) ?? 0) + 1)))
    return [...tally.entries()].filter(([k]) => FLAG_META[k])
  }, [rows])

  const total = rows.length || 1

  return (
    <Card className="p-5 sm:p-6">
      <h3 className="text-base font-bold tracking-tight text-text m-0">Yang dikerjakan kode, bukan model</h3>
      <p className="mt-1 text-sm text-text-dim m-0">
        Dihitung dari {rows.length} baris di atas. Model hanya menerima hasil bersihnya.
      </p>

      <ul className="mt-5 space-y-3.5 m-0 p-0 list-none">
        {fixes.map((f, i) => (
          <li key={f.label}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-semibold text-text">{f.label}</span>
              <span className="font-mono text-xs tabular-nums text-text-dim">
                {f.n}<span className="text-text-faint"> / {rows.length}</span>
              </span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-bg-2 overflow-hidden">
              <motion.div
                className="h-full rounded-full bg-amber"
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${(f.n / total) * 100}%` }}
                transition={{ duration: reduce ? 0 : 0.7, delay: reduce ? 0 : 0.08 * i, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <p className="mt-1 text-xs text-text-faint m-0">{f.hint}</p>
          </li>
        ))}
      </ul>

      {flags.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-faint m-0">
            Tidak dibetulkan diam-diam, ditandai untuk manusia
          </p>
          <ul className="mt-3 flex flex-wrap gap-2 m-0 p-0 list-none">
            {flags.map(([key, n]) => (
              <li
                key={key}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-pill border border-line-strong bg-bg-2 px-3 py-1 text-xs font-semibold',
                  TONE_TEXT[FLAG_META[key].tone],
                )}
              >
                {FLAG_META[key].label}
                <span className="font-mono tabular-nums text-text-dim">{n}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}
