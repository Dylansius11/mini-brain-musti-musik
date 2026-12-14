import { ArrowLeftRight, Check, Equal, AlertTriangle } from 'lucide-react'
import type { NameMatchCandidate, StudentRecord } from '../../api/types'
import { cn } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Button, Card, Pill } from '../ui/Primitives'

const STATUS_LABEL: Record<string, string> = {
  active: 'Aktif',
  paused: 'Cuti',
  stopped: 'Berhenti',
}

const FLAG_LABELS: Record<string, string> = {
  duplicate_name: 'Nama kembar',
  single_word_name: 'Nama 1 kata (K02)',
  phone_length_unusual: 'Nomor 11 digit',
  date_ambiguous_dmy: 'Tanggal bisa DD/MM atau MM/DD',
  teacher_unknown: 'Guru tidak dikenal',
}

interface StudentComparePanelProps {
  students: StudentRecord[]
  leftId: string
  rightId: string
  onChangeLeft: (id: string) => void
  onChangeRight: (id: string) => void
  onSwap: () => void
  activeQuery?: string
  matcherScores?: Record<string, NameMatchCandidate>
}

export function StudentComparePanel({
  students,
  leftId,
  rightId,
  onChangeLeft,
  onChangeRight,
  onSwap,
  activeQuery,
  matcherScores = {},
}: StudentComparePanelProps) {
  const left = students.find((s) => s.id === leftId) ?? students[2]
  const right = students.find((s) => s.id === rightId) ?? students[16]

  if (!left || !right) return null

  const fields: Array<{
    label: string
    leftVal: string
    rightVal: string
    mono?: boolean
  }> = [
    { label: 'Nama bersih', leftVal: left.name, rightVal: right.name },
    { label: 'No WA (K19)', leftVal: left.phone_masked, rightVal: right.phone_masked, mono: true },
    { label: 'Guru', leftVal: left.teacher, rightVal: right.teacher },
    {
      label: 'Status',
      leftVal: STATUS_LABEL[left.status] ?? left.status,
      rightVal: STATUS_LABEL[right.status] ?? right.status,
    },
    {
      label: 'Sisa sesi',
      leftVal: `${left.sessions_left} sesi`,
      rightVal: `${right.sessions_left} sesi`,
      mono: true,
    },
    { label: 'Tanggal gabung', leftVal: left.join, rightVal: right.join, mono: true },
    {
      label: 'Temuan kualitas',
      leftVal: left.flags.map((f) => FLAG_LABELS[f] ?? f).join(', ') || 'Tidak ada',
      rightVal: right.flags.map((f) => FLAG_LABELS[f] ?? f).join(', ') || 'Tidak ada',
    },
  ]

  const leftScore = matcherScores[left.id]
  const rightScore = matcherScores[right.id]

  return (
    <Card className="space-y-4 border-line-strong">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-text m-0">
            Bandingkan dua murid
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-text-dim m-0">
            Pilih dua baris mana saja atau klik pasangan ambigu di bawah untuk melihat perbedaan bidang demi bidang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onChangeLeft('M03')
              onChangeRight('M17')
            }}
            className={cn(
              'min-h-[36px] rounded-pill border px-3 text-xs font-mono font-semibold transition-colors cursor-pointer',
              left.id === 'M03' && right.id === 'M17'
                ? 'border-amber/60 bg-amber/15 text-amber'
                : 'border-line-strong bg-bg-2 text-text-dim hover:text-text',
            )}
          >
            M03 vs M17 (Budi)
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeLeft('M08')
              onChangeRight('M21')
            }}
            className={cn(
              'min-h-[36px] rounded-pill border px-3 text-xs font-mono font-semibold transition-colors cursor-pointer',
              left.id === 'M08' && right.id === 'M21'
                ? 'border-amber/60 bg-amber/15 text-amber'
                : 'border-line-strong bg-bg-2 text-text-dim hover:text-text',
            )}
          >
            M08 vs M21 (Cherry)
          </button>
        </div>
      </div>

      {/* Selector row with Swap Sides button */}
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 items-center">
        <div className="flex items-center gap-2 rounded-[12px] border border-line bg-bg-2/70 px-3 py-2">
          <SourceKeyChip sourceId={left.id} />
          <select
            aria-label="Pilih murid sisi kiri"
            value={left.id}
            onChange={(e) => onChangeLeft(e.target.value)}
            className="flex-1 min-w-0 bg-transparent text-sm font-bold text-text focus:outline-none cursor-pointer"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id} className="bg-bg-1 text-text">
                {s.id} · {s.name} ({s.teacher})
              </option>
            ))}
          </select>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={onSwap}
          aria-label="Tukar sisi kiri dan kanan"
          className="justify-self-center"
        >
          <ArrowLeftRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="sm:hidden">Tukar sisi</span>
        </Button>

        <div className="flex items-center gap-2 rounded-[12px] border border-line bg-bg-2/70 px-3 py-2">
          <SourceKeyChip sourceId={right.id} />
          <select
            aria-label="Pilih murid sisi kanan"
            value={right.id}
            onChange={(e) => onChangeRight(e.target.value)}
            className="flex-1 min-w-0 bg-transparent text-sm font-bold text-text focus:outline-none cursor-pointer"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id} className="bg-bg-1 text-text">
                {s.id} · {s.name} ({s.teacher})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live matcher score breakdown when a query is active */}
      {activeQuery && (leftScore || rightScore) && (
        <div className="rounded-[12px] border border-amber/30 bg-amber/[0.06] px-4 py-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            { student: left, score: leftScore, side: 'Kiri' },
            { student: right, score: rightScore, side: 'Kanan' },
          ].map(({ student, score }) => (
            <div key={student.id} className="flex items-center justify-between gap-2">
              <span className="text-text-dim">
                Skor terhadap <code className="font-mono text-text">&ldquo;{activeQuery}&rdquo;</code> ({student.id})
              </span>
              {score ? (
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-amber tabular-nums">
                  {score.score.toFixed(2)}
                  {score.reason && (
                    <span className="text-[10px] font-semibold text-text-dim">
                      ({score.reason})
                    </span>
                  )}
                </span>
              ) : (
                <span className="font-mono text-text-faint">&lt; 0.60</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Field-by-field comparison rows */}
      <div className="divide-y divide-line rounded-[12px] border border-line bg-bg/60 overflow-hidden text-xs">
        {fields.map((row) => {
          const same = row.leftVal === row.rightVal
          return (
            <div
              key={row.label}
              className={cn(
                'grid grid-cols-1 sm:grid-cols-[150px_minmax(0,1fr)_96px_minmax(0,1fr)] gap-2 sm:gap-3 px-4 py-2.5 items-center',
                !same && 'bg-amber/[0.03]',
              )}
            >
              <span className="font-semibold text-text-dim">{row.label}</span>

              <span
                className={cn(
                  'text-text font-semibold break-words',
                  row.mono && 'font-mono tabular-nums',
                )}
              >
                <span className="sm:hidden text-text-faint mr-1.5 font-mono">{left.id}:</span>
                {row.leftVal}
              </span>

              <div className="sm:justify-self-center">
                {same ? (
                  <Pill tone="dim" className="text-[10px] py-0">
                    <Equal className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                    Sama
                  </Pill>
                ) : (
                  <Pill tone="amber" className="text-[10px] py-0">
                    <AlertTriangle className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                    Berbeda
                  </Pill>
                )}
              </div>

              <span
                className={cn(
                  'text-text font-semibold break-words sm:text-right',
                  row.mono && 'font-mono tabular-nums',
                )}
              >
                <span className="sm:hidden text-text-faint mr-1.5 font-mono">{right.id}:</span>
                {row.rightVal}
              </span>
            </div>
          )
        })}
      </div>

      {left.name === right.name && left.id !== right.id && (
        <div className="flex items-center gap-2 text-xs text-st-ambiguous font-semibold">
          <Check className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>
            Nama sama persis ({left.name}), tetapi guru, status, dan sisa sesi berbeda. Sistem tidak pernah memilih salah satu secara diam-diam.
          </span>
        </div>
      )}
    </Card>
  )
}
