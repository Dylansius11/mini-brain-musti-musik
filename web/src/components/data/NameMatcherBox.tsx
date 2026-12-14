import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Search, AlertCircle } from 'lucide-react'
import { api } from '../../api/client'
import type { NameMatchCandidate, NameMatchResponse } from '../../api/types'
import { cn } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Button, Card, Pill } from '../ui/Primitives'

const PRESETS = [
  'Cherry',
  'Budi Santoso',
  'Dimas Prakoso',
  '0812-0000-0109',
  'rina s',
]

function buildResultSentence(res: NameMatchResponse): string {
  if (res.note) return res.note
  if (res.ambiguous && res.matches.length >= 2) {
    return `${res.matches.length} murid cocok. Sistem tidak memilih.`
  }
  if (res.no_match) {
    if (res.near.length > 0) {
      const top = res.near[0]
      return `Tidak ada yang cocok. Mirip: ${top.name} (${top.id}).`
    }
    return 'Tidak ada murid yang cocok di data.'
  }
  if (res.matches.length === 1) {
    const only = res.matches[0]
    return `1 murid cocok pasti: ${only.name} (${only.id}).`
  }
  return `${res.matches.length} murid cocok.`
}

function CandidateBar({
  candidate,
  label,
}: {
  candidate: NameMatchCandidate
  label: 'cocok' | 'mirip'
}) {
  const pct = Math.max(4, Math.min(100, Math.round(candidate.score * 100)))
  const isMatch = label === 'cocok'

  return (
    <div className="space-y-1.5 rounded-[12px] border border-line bg-bg-2/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <SourceKeyChip sourceId={candidate.id} />
          <div className="min-w-0">
            <span className="text-sm font-bold text-text block truncate">
              {candidate.name}
            </span>
            {candidate.teacher && (
              <span className="text-xs text-text-dim">
                {candidate.teacher}
                {candidate.sessions_left !== undefined
                  ? ` · sisa ${candidate.sessions_left} sesi`
                  : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Pill tone={isMatch ? 'amber' : 'ambiguous'}>{label}</Pill>
          <span className="font-mono text-xs font-bold text-text tabular-nums w-10 text-right">
            {candidate.score.toFixed(2)}
          </span>
        </div>
      </div>

      <div className="h-1.5 w-full rounded-full bg-bg-3 overflow-hidden">
        <div
          style={{ width: `${pct}%` }}
          className={cn(
            'h-full rounded-full transition-[width] duration-300 ease-out',
            isMatch ? 'bg-amber' : 'bg-st-ambiguous',
          )}
        />
      </div>
    </div>
  )
}

export function NameMatcherBox() {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<NameMatchResponse | null>(null)

  const matchMutation = useMutation({
    mutationFn: (name: string) => api.matchName(name),
    onSuccess: (data) => setResult(data),
  })

  const runMatch = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    setQuery(trimmed)
    matchMutation.mutate(trimmed)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    runMatch(query)
  }

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-[1.375rem] font-bold tracking-tight text-text m-0">
          Coba cocokkan nama
        </h2>
        <p className="mt-1 text-sm text-text-dim m-0">
          Uji langsung mesin pencocokan deterministik sebelum hasil diberikan ke model AI.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik nama, nomor HP, atau ejaan guru..."
            aria-label="Masukkan nama untuk dicocokkan"
            className="h-11 w-full rounded-pill border border-line-strong bg-bg-2 pl-10 pr-4 text-sm text-text placeholder:text-text-faint focus:border-amber focus:outline-none"
          />
        </div>
        <Button type="submit" disabled={!query.trim() || matchMutation.isPending}>
          {matchMutation.isPending ? 'Mencocokkan...' : 'Cocokkan'}
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-faint mr-1">
          Contoh cepat
        </span>
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => runMatch(preset)}
            className={cn(
              'min-h-[38px] rounded-pill border px-3 text-xs font-mono font-semibold transition-colors cursor-pointer active:scale-[0.97]',
              query === preset
                ? 'border-amber/60 bg-amber/15 text-amber'
                : 'border-line-strong bg-bg-2 text-text-dim hover:text-text hover:border-amber/40',
            )}
          >
            {preset}
          </button>
        ))}
      </div>

      {matchMutation.isError && (
        <div className="flex items-center gap-2 text-xs text-st-conflict">
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>Gagal menjalankan pencocokan nama.</span>
        </div>
      )}

      {result && (
        <div className="space-y-3 pt-2 border-t border-line">
          <p
            className={cn(
              'text-sm font-bold m-0',
              result.ambiguous
                ? 'text-st-ambiguous'
                : result.no_match
                  ? 'text-text-dim'
                  : 'text-amber',
            )}
          >
            {buildResultSentence(result)}
          </p>

          <div className="space-y-2">
            {result.matches.map((c) => (
              <CandidateBar key={`m-${c.id}`} candidate={c} label="cocok" />
            ))}
            {result.near.map((c) => (
              <CandidateBar key={`n-${c.id}`} candidate={c} label="mirip" />
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}
