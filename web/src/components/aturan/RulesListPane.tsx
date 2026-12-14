import { useMemo, useState } from 'react'
import { Search, ChevronDown, CheckCircle2, PauseCircle, Replace } from 'lucide-react'
import type { RuleRecord } from '../../api/types'
import { cn, formatDateId, formatDateTimeId } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Card, Pill } from '../ui/Primitives'

const DOMAINS = [
  { id: 'all', label: 'Semua' },
  { id: 'admin', label: 'admin' },
  { id: 'trial', label: 'trial' },
  { id: 'worklist', label: 'worklist' },
  { id: 'onboarding', label: 'onboarding' },
  { id: 'messaging', label: 'messaging' },
  { id: 'data', label: 'data' },
  { id: 'meeting', label: 'meeting' },
]

interface RulesListPaneProps {
  rules: RuleRecord[]
  asOf: string
  recentlyChangedIds: string[]
  isLoading: boolean
}

export function RulesListPane({
  rules,
  asOf,
  recentlyChangedIds,
  isLoading,
}: RulesListPaneProps) {
  const [search, setSearch] = useState('')
  const [domain, setDomain] = useState('all')
  const [expandedVersions, setExpandedVersions] = useState<Record<string, boolean>>({})

  // Determine which rules are superseded by another active rule
  const supersededByMap = useMemo(() => {
    const map: Record<string, string> = {}
    for (const r of rules) {
      if (r.status === 'active' && r.supersedes?.length) {
        for (const oldId of r.supersedes) {
          map[oldId] = r.id
        }
      }
    }
    return map
  }, [rules])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rules.filter((r) => {
      if (domain !== 'all' && r.domain !== domain) return false
      if (q) {
        const hay = `${r.id} ${r.source} ${r.domain} ${r.text}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [rules, search, domain])

  const toggleVersion = (id: string) => {
    setExpandedVersions((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <section aria-labelledby="rules-list-heading" className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="rules-list-heading" className="text-[1.375rem] font-bold tracking-tight text-text m-0">
            Daftar Aturan
          </h2>
          <p className="mt-0.5 text-xs text-text-dim m-0">
            {filtered.length} dari {rules.length} aturan perusahaan (K01 sampai K20)
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari isi aturan atau kode (misal K06, trial)..."
          aria-label="Cari aturan"
          className="h-11 w-full rounded-pill border border-line-strong bg-bg-2 pl-10 pr-4 text-sm text-text placeholder:text-text-faint focus:border-amber focus:outline-none"
        />
      </div>

      {/* Domain filter chips */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter domain aturan">
        {DOMAINS.map((d) => {
          const active = domain === d.id
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => setDomain(d.id)}
              aria-pressed={active}
              className={cn(
                'min-h-[38px] rounded-pill border px-3 text-xs font-semibold transition-colors cursor-pointer',
                active
                  ? 'border-amber/60 bg-amber/15 text-amber'
                  : 'border-line bg-bg-1 text-text-dim hover:text-text hover:border-line-strong',
              )}
            >
              {d.label}
            </button>
          )
        })}
      </div>

      {/* Rules List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-card border border-line bg-bg-1 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
          {filtered.map((rule) => {
            const supersededBy = supersededByMap[rule.id]
            const isSuperseded =
              Boolean(supersededBy) ||
              (rule.annotation?.toLowerCase().includes('digantikan') ?? false)
            const isOnHold = rule.status === 'on_hold'
            const isRecentlyChanged = recentlyChangedIds.includes(rule.id)
            const hasVersions = (rule.versions?.length ?? 0) > 1
            const isExpanded = Boolean(expandedVersions[rule.id])

            return (
              <Card
                key={`${rule.id}-${rule.effective_from}-${rule.status}`}
                className={cn(
                  'p-4 space-y-2.5 transition-opacity',
                  isSuperseded && 'opacity-60 border-dashed',
                  isOnHold && 'border-amber/35 bg-amber/[0.04]',
                  isRecentlyChanged && 'ok-row-pulse',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SourceKeyChip sourceId={rule.id} asOf={asOf} />
                    <span className="text-xs text-text-dim">
                      {rule.source} · {formatDateId(rule.effective_from)}
                    </span>
                    <Pill tone="dim" className="text-[11px] py-0">
                      {rule.domain}
                    </Pill>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isRecentlyChanged && (
                      <Pill tone="ok" className="text-[11px]">
                        Baru diperbarui
                      </Pill>
                    )}

                    {isSuperseded ? (
                      <Pill tone="dim" className="text-[11px]">
                        <Replace className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                        {supersededBy ? `digantikan ${supersededBy}` : rule.annotation}
                      </Pill>
                    ) : isOnHold ? (
                      <Pill tone="amber" className="text-[11px]">
                        <PauseCircle className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                        Ditahan
                      </Pill>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ok">
                        <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        Aktif
                      </span>
                    )}
                  </div>
                </div>

                <p
                  className={cn(
                    'text-sm leading-relaxed m-0',
                    isSuperseded ? 'text-text-dim' : 'text-text',
                  )}
                >
                  {rule.text}
                </p>

                {isOnHold && rule.annotation && (
                  <p className="text-xs text-amber font-medium m-0">
                    Catatan: {rule.annotation}
                  </p>
                )}

                {/* Tiny version timeline dot row */}
                {rule.versions && rule.versions.length > 0 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => toggleVersion(rule.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-2 min-h-[32px] text-[11px] font-semibold text-text-dim hover:text-text transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        {rule.versions.map((_v, i) => (
                          <span key={i} className="inline-flex items-center">
                            <span
                              className={cn(
                                'h-2 w-2 rounded-full',
                                i === rule.versions.length - 1
                                  ? hasVersions
                                    ? 'bg-ok'
                                    : 'bg-amber'
                                  : 'bg-text-faint',
                              )}
                            />
                            {i < rule.versions.length - 1 && (
                              <span className="w-3 h-px bg-line-strong mx-0.5" />
                            )}
                          </span>
                        ))}
                      </span>
                      <span>
                        {rule.versions.length} versi
                        {hasVersions ? ' (diperbarui)' : ''}
                      </span>
                      <ChevronDown
                        className={cn(
                          'w-3.5 h-3.5 transition-transform duration-150',
                          isExpanded && 'rotate-180',
                        )}
                        strokeWidth={1.75}
                      />
                    </button>

                    {isExpanded && (
                      <ol className="mt-2 space-y-2 border-l border-line-strong pl-3 ml-1 list-none text-xs">
                        {rule.versions.map((v, i) => (
                          <li key={`${v.effective_from}-${i}`} className="relative">
                            <span
                              className={cn(
                                'absolute -left-[16.5px] top-1.5 h-2 w-2 rounded-full',
                                i === rule.versions.length - 1 ? 'bg-amber' : 'bg-text-faint',
                              )}
                              aria-hidden="true"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-text">
                                Berlaku {formatDateId(v.effective_from)}
                              </span>
                              <Pill tone={v.status === 'active' ? 'ok' : 'amber'}>
                                {v.status === 'active' ? 'Aktif' : 'Ditahan'}
                              </Pill>
                              {v.decided_by ? (
                                <span className="text-text-dim">
                                  disetujui {v.decided_by}
                                  {v.decided_at ? `, ${formatDateTimeId(v.decided_at)}` : ''}
                                </span>
                              ) : (
                                <span className="text-text-faint">aturan awal</span>
                              )}
                            </div>
                            <p className="mt-1 text-text-dim leading-relaxed m-0">{v.text}</p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </section>
  )
}
