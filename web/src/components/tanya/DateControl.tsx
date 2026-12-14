import { useState } from 'react'
import { Calendar, History } from 'lucide-react'
import { cn, formatDateId } from '../../lib/format'
import { AdaptiveOverlay } from '../ui/Overlay'

interface DateControlProps {
  value: string
  today: string
  onChange: (nextDate: string) => void
  className?: string
}

export function DateControl({ value, today, onChange, className }: DateControlProps) {
  const [open, setOpen] = useState(false)
  const isTimeTravel = value !== today

  const presets = [
    { label: 'Hari ini (14 Des 2026)', date: today },
    { label: 'Mulai 15 Des 2026 (setelah update K06)', date: '2026-12-15' },
    { label: '10 Des 2026 (sebelum chat 12 Des)', date: '2026-12-10' },
  ]

  return (
    <AdaptiveOverlay
      open={open}
      onOpenChange={setOpen}
      title="Pilih tanggal berlaku (as_of)"
      contentClassName="w-[320px]"
      trigger={
        <button
          type="button"
          className={cn(
            'inline-flex items-center gap-2 min-h-[40px] rounded-pill border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
            isTimeTravel
              ? 'border-amber/55 bg-amber/14 text-amber hover:bg-amber/20'
              : 'border-line-strong bg-bg-2 text-text-dim hover:text-text hover:border-line-strong',
            className,
          )}
        >
          {isTimeTravel ? (
            <History className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Calendar className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="whitespace-nowrap">
            <span className="hidden sm:inline">Per tanggal </span>
            {formatDateId(value)}
          </span>
        </button>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-text-dim m-0">
          Aturan yang dipakai adalah versi terakhir yang sudah berlaku pada tanggal ini.
        </p>

        <div className="space-y-1.5">
          <label
            htmlFor="as-of-date-input"
            className="block text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim"
          >
            Tanggal kustom
          </label>
          <input
            id="as-of-date-input"
            type="date"
            value={value}
            onChange={(e) => {
              if (e.target.value) {
                onChange(e.target.value)
                setOpen(false)
              }
            }}
            className="w-full min-h-[44px] rounded-[12px] border border-line-strong bg-bg-2 px-3 text-sm font-mono text-text"
          />
        </div>

        <div className="space-y-1.5 pt-1">
          <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim">
            Cepat pilih
          </span>
          {presets.map((p) => (
            <button
              key={p.date}
              type="button"
              onClick={() => {
                onChange(p.date)
                setOpen(false)
              }}
              className={cn(
                'flex w-full items-center justify-between rounded-[10px] border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer min-h-[40px]',
                value === p.date
                  ? 'border-amber/50 bg-amber/12 text-amber font-semibold'
                  : 'border-line bg-bg-2/50 text-text hover:bg-bg-3',
              )}
            >
              <span>{p.label}</span>
              <span className="font-mono text-[11px] opacity-80">{p.date}</span>
            </button>
          ))}
        </div>
      </div>
    </AdaptiveOverlay>
  )
}
