import { useEffect, useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Search, AlertCircle, Phone, GraduationCap, GitCompareArrows } from 'lucide-react'
import { api } from '../../api/client'
import type {
  CompactStudent,
  NameMatchByNameResponse,
  NameMatchCandidate,
  NameMatchResponse,
} from '../../api/types'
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

const STATUS_LABEL: Record<string, string> = {
  active: 'Aktif',
  paused: 'Cuti',
  stopped: 'Berhenti',
}

const REASON_LABELS: Record<string, string> = {
  exact: 'sama persis',
  token_match: 'cocok kata penuh',
  fuzzy: 'mirip ejaan',
}

function buildNameResultSentence(res: NameMatchByNameResponse): string {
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
  const reasonLabel = candidate.reason
    ? (REASON_LABELS[candidate.reason] ?? candidate.reason)
    : candidate.score === 1
      ? 'sama persis'
      : candidate.score >= 0.85
        ? 'cocok kata penuh'
        : 'mirip ejaan'

  return (
    <div className="space-y-1.5 rounded-[12px] border border-line bg-bg-2/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <SourceKeyChip sourceId={candidate.id} />
          <div className="min-w-0">
            <span className="text-sm font-bold text-text block truncate">
              {candidate.name}
            </span>
            <span className="text-xs text-text-dim">
              {candidate.teacher ?? ''}
              {candidate.sessions_left !== undefined
                ? ` · sisa ${candidate.sessions_left} sesi`
                : ''}
              {' · '}
              <span className="text-text-faint">{reasonLabel}</span>
            </span>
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

function StudentMatchRow({ student }: { student: CompactStudent }) {
  const statusLabel = student.status
    ? (STATUS_LABEL[student.status] ?? student.status)
    : null

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line bg-bg-2/60 px-3.5 py-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <SourceKeyChip sourceId={student.id} />
        <div className="min-w-0">
          <span className="text-sm font-bold text-text block truncate">
            {student.name}
          </span>
          <span className="text-xs text-text-dim">
            {student.teacher ?? ''}
            {student.sessions_left !== undefined
              ? ` · sisa ${student.sessions_left} sesi`
              : ''}
            {student.phone_masked ? ` · ${student.phone_masked}` : ''}
          </span>
        </div>
      </div>

      {statusLabel && (
        <Pill
          tone={
            student.status === 'active'
              ? 'ok'
              : student.status === 'paused'
                ? 'amber'
                : 'dim'
          }
        >
          {statusLabel}
        </Pill>
      )}
    </div>
  )
}

interface NameMatcherBoxProps {
  onComparePair?: (leftId: string, rightId: string) => void
  onQueryResult?: (query: string, scores: Record<string, NameMatchCandidate>) => void
}

export function NameMatcherBox({ onComparePair, onQueryResult }: NameMatcherBoxProps) {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<NameMatchResponse | null>(null)

  const matchMutation = useMutation({
    mutationFn: (name: string) => api.matchName(name),
    onSuccess: (data, variables) => {
      setResult(data)
      if (data.kind !== 'phone' && data.kind !== 'teacher') {
        const scoreMap: Record<string, NameMatchCandidate> = {}
        for (const c of [...data.matches, ...data.near]) {
          scoreMap[c.id] = c
        }
        onQueryResult?.(variables, scoreMap)
      } else {
        onQueryResult?.(variables, {})
      }
    },
  })

  // Live debounced re-ranking when user edits the query
  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed) return
    const timer = window.setTimeout(() => {
      matchMutation.mutate(trimmed)
    }, 220)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  const runImmediate = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    setQuery(trimmed)
    matchMutation.mutate(trimmed)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    runImmediate(query)
  }

  const topTwoNameIds =
    result && result.kind !== 'phone' && result.kind !== 'teacher'
      ? [...result.matches, ...result.near].slice(0, 2).map((c) => c.id)
      : []

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-text m-0">
          Uji pencocokan langsung
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-text-dim m-0">
          Ketik atau ubah kueri di bawah untuk melihat kandidat berubah peringkat secara langsung (nama, nomor HP, atau ejaan guru).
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
            aria-label="Masukkan nama, nomor HP, atau guru untuk dicocokkan"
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
            onClick={() => runImmediate(preset)}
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

      {result && result.kind === 'phone' && (
        <div className="space-y-3 pt-2 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-amber shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <p className="text-sm font-bold text-text m-0">
                Pencarian nomor HP:{' '}
                <span className="font-mono text-amber">{result.masked}</span>
              </p>
            </div>
            <Pill tone="dim" className="text-[11px]">
              Disamarkan (K19)
            </Pill>
          </div>

          {result.students.length === 0 ? (
            <p className="text-xs text-text-dim m-0">
              Tidak ada murid dengan nomor tersebut di data.
            </p>
          ) : (
            <div className="space-y-2">
              {result.students.map((s) => (
                <StudentMatchRow key={s.id} student={s} />
              ))}
            </div>
          )}
        </div>
      )}

      {result && result.kind === 'teacher' && (
        <div className="space-y-3 pt-2 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <GraduationCap
                className="w-4 h-4 text-amber shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h3 className="text-sm font-bold text-text m-0">
                {result.teacher.display}{' '}
                <span className="font-medium text-text-dim">
                  ({result.teacher.name})
                </span>
              </h3>
              <Pill tone="amber" className="font-mono text-[11px]">
                {result.teacher.id}
              </Pill>
            </div>

            <span className="font-mono text-xs text-text-dim tabular-nums">
              {result.students.length} murid (
              {result.students.filter((s) => s.status === 'active').length} aktif)
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {result.students.map((s) => (
              <StudentMatchRow key={s.id} student={s} />
            ))}
          </div>
        </div>
      )}

      {result && result.kind !== 'phone' && result.kind !== 'teacher' && (
        <div className="space-y-3 pt-2 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-2">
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
              {buildNameResultSentence(result)}
            </p>

            {topTwoNameIds.length === 2 && onComparePair && (
              <button
                type="button"
                onClick={() => onComparePair(topTwoNameIds[0], topTwoNameIds[1])}
                className="inline-flex items-center gap-1.5 min-h-[34px] rounded-pill border border-amber/45 bg-amber/12 px-3 text-xs font-bold text-amber hover:bg-amber/20 transition-colors cursor-pointer"
              >
                <GitCompareArrows className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                Bandingkan {topTwoNameIds[0]} vs {topTwoNameIds[1]}
              </button>
            )}
          </div>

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
