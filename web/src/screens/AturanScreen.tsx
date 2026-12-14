import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import { RulesListPane } from '../components/aturan/RulesListPane'
import { UsulanPane } from '../components/aturan/UsulanPane'

interface AturanScreenProps {
  asOf: string
  today: string
  onAsOfChange: (next: string) => void
  resetSignal: number
}

export function AturanScreen({
  asOf,
  today,
  onAsOfChange,
  resetSignal,
}: AturanScreenProps) {
  const queryClient = useQueryClient()
  const [recentlyChangedIds, setRecentlyChangedIds] = useState<string[]>([])

  const rulesQuery = useQuery({
    queryKey: ['rules', asOf],
    queryFn: () => api.getRules(asOf),
    staleTime: 15_000,
  })

  const handleApprovedRules = (ruleIds: string[], effectiveFrom: string) => {
    setRecentlyChangedIds(ruleIds)
    // If an approved rule takes effect in the future (e.g. 15 Des), shift as_of so user sees the update live
    if (effectiveFrom > asOf) {
      onAsOfChange(effectiveFrom)
    }
    void queryClient.invalidateQueries({ queryKey: ['rules'] })
    void queryClient.invalidateQueries({ queryKey: ['source'] })
  }

  return (
    <div className="space-y-6">
      <div className="max-w-[760px]">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-amber m-0">
          Aturan & Pembaruan
        </p>
        <h1 className="mt-1 text-[2rem] font-extrabold tracking-tight text-text m-0">
          Sumber kebenaran yang hidup.
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-text-dim m-0">
          Semua aturan berversi dengan tanggal berlaku. Perubahan dari chat selalu menjadi usulan dulu sampai disetujui manusia.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] items-start">
        <RulesListPane
          rules={rulesQuery.data?.rules ?? []}
          asOf={asOf}
          today={today}
          onAsOfChange={onAsOfChange}
          recentlyChangedIds={recentlyChangedIds}
          isLoading={rulesQuery.isLoading}
        />

        <UsulanPane
          onApprovedRules={handleApprovedRules}
          resetSignal={resetSignal}
        />
      </div>
    </div>
  )
}
