import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import { STATIC_RULES } from '../data/staticCatalog'
import { RulesListPane } from '../components/aturan/RulesListPane'
import { UsulanPane } from '../components/aturan/UsulanPane'

interface AturanScreenProps {
  asOf: string
  onAsOfChange: (next: string) => void
  resetSignal: number
}

export function AturanScreen({
  asOf,
  onAsOfChange,
  resetSignal,
}: AturanScreenProps) {
  const queryClient = useQueryClient()
  const [recentlyChangedIds, setRecentlyChangedIds] = useState<string[]>([])

  const rulesQuery = useQuery({
    queryKey: ['rules', asOf],
    queryFn: () => api.getRules(asOf),
    staleTime: 15_000,
    retry: 0,
  })

  const rules =
    rulesQuery.data?.rules && rulesQuery.data.rules.length > 0
      ? rulesQuery.data.rules
      : STATIC_RULES

  const domainByRule = Object.fromEntries(rules.map((r) => [r.id, r.domain]))

  const handleApprovedRules = (ruleIds: string[], effectiveFrom: string) => {
    setRecentlyChangedIds(ruleIds)
    if (effectiveFrom > asOf) {
      onAsOfChange(effectiveFrom)
    }
    void queryClient.invalidateQueries({ queryKey: ['rules'] })
    void queryClient.invalidateQueries({ queryKey: ['source'] })
  }

  return (
    <div className="space-y-8">
      <div className="max-w-[740px]">
        <h1 className="text-[2rem] font-extrabold tracking-[-0.025em] text-text m-0 leading-tight">
          Sumber kebenaran yang hidup.
        </h1>
        <p className="mt-2 text-sm sm:text-base text-text-dim m-0">
          Semua aturan berversi dengan tanggal berlaku. Perubahan dari chat selalu menjadi usulan dulu sampai disetujui manusia.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] items-start">
        <RulesListPane
          rules={rules}
          asOf={asOf}
          recentlyChangedIds={recentlyChangedIds}
          isLoading={rulesQuery.isLoading && rules.length === 0}
        />

        <div className="scroll-x-hint min-w-0 xl:sticky xl:top-[80px] xl:max-h-[calc(100dvh-96px)] xl:overflow-y-auto xl:pr-3">
          <UsulanPane
            onApprovedRules={handleApprovedRules}
            resetSignal={resetSignal}
            domainByRule={domainByRule}
          />
        </div>
      </div>
    </div>
  )
}
