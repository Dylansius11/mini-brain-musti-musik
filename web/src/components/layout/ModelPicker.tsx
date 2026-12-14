import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { api } from '../../api/client'
import { cn, formatPercent, formatRupiah } from '../../lib/format'
import { setChosenProfile, useChosenProfile } from '../../lib/modelProfile'
import { AdaptiveOverlay } from '../ui/Overlay'

/** Resolve which profile Tanya should use: the user's pick if it still exists, else the server default. */
export function useActiveProfile() {
  const chosen = useChosenProfile()
  const configQuery = useQuery({
    queryKey: ['config'],
    queryFn: () => api.getConfig(),
    staleTime: 300_000,
    retry: 0,
  })
  const profiles = configQuery.data?.profiles ?? []
  const defaultId = configQuery.data?.default_profile ?? null
  const activeId = profiles.some((p) => p.id === chosen) ? chosen : defaultId
  const active = profiles.find((p) => p.id === activeId) ?? null
  return { profiles, defaultId, activeId, active }
}

export function ModelPicker({ trigger }: { trigger: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { profiles, defaultId, activeId } = useActiveProfile()
  const evalQuery = useQuery({
    queryKey: ['eval-results'],
    queryFn: () => api.getEvalResults(),
    staleTime: 300_000,
    retry: 0,
  })
  const results = evalQuery.data && 'models' in evalQuery.data ? evalQuery.data : null
  const measured = results && !results._mock ? results.models : []

  return (
    <AdaptiveOverlay
      open={open}
      onOpenChange={setOpen}
      title="Model untuk tab Tanya"
      contentClassName="w-[340px]"
      trigger={trigger}
    >
      <div className="space-y-2">
        {profiles.map((p) => {
          const m = measured.find((x) => x.profile === p.id)
          const selected = p.id === activeId
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setChosenProfile(p.id === defaultId ? null : p.id)
                setOpen(false)
              }}
              className={cn(
                'w-full rounded-[12px] border px-3 py-2.5 text-left transition-colors cursor-pointer',
                selected ? 'border-amber/60 bg-amber/[0.08]' : 'border-line bg-bg-2/50 hover:border-line-strong',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-text">{p.label}</span>
                <span className="flex items-center gap-1.5">
                  {p.id === defaultId && (
                    <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-text-faint">
                      Bawaan
                    </span>
                  )}
                  {selected && <Check className="w-3.5 h-3.5 text-amber" strokeWidth={2.25} />}
                </span>
              </div>
              {m && (
                <p className="m-0 mt-1 text-[11px] leading-snug text-text-dim">
                  Akurasi {formatPercent(m.mean_accuracy)} · {formatRupiah(m.cost_idr_per_1000)} per 1.000
                  pertanyaan
                </p>
              )}
            </button>
          )
        })}
        <p className="m-0 pt-1 text-[11px] leading-relaxed text-text-faint">
          Berlaku untuk pertanyaan di tab Tanya. Ekstraksi chat di tab Aturan memakai model bawaan.
          Coba soal 1 dan 6 dengan dua model untuk melihat bedanya.
        </p>
      </div>
    </AdaptiveOverlay>
  )
}
