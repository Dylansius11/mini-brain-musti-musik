import { useMemo, useState } from 'react'
import { Search, Filter, GitCompareArrows } from 'lucide-react'
import type { StudentRecord } from '../../api/types'
import { cn } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Card, Pill } from '../ui/Primitives'
import { Tooltip } from '../ui/Overlay'

export const FLAG_META: Record<string, { label: string; tone: 'conflict' | 'amber' | 'ambiguous' }> = {
  duplicate_name: { label: 'Nama kembar', tone: 'ambiguous' },
  single_word_name: { label: 'Nama 1 kata (K02)', tone: 'conflict' },
  phone_length_unusual: { label: 'Nomor 11 digit', tone: 'amber' },
  date_ambiguous_dmy: { label: 'Tanggal bisa DD/MM atau MM/DD', tone: 'amber' },
  teacher_unknown: { label: 'Guru tidak dikenal', tone: 'conflict' },
}

const STATUS_LABEL: Record<string, string> = {
  active: 'Aktif',
  paused: 'Cuti',
  stopped: 'Berhenti',
}

export function isStatusChanged(rawStatus: string, cleanStatus: string): boolean {
  const cleanLabel = STATUS_LABEL[cleanStatus] ?? cleanStatus
  return rawStatus !== cleanLabel
}

export function isPhoneChanged(rawPhone: string, cleanMasked: string): boolean {
  return rawPhone !== cleanMasked && /[+\-\s]/.test(rawPhone)
}

function rowHasAnyChange(row: StudentRecord): boolean {
  return (
    row.raw.teacher !== row.teacher ||
    isStatusChanged(row.raw.status, row.status) ||
    row.raw.join !== row.join ||
    isPhoneChanged(row.raw.phone, row.phone_masked)
  )
}

function InlineDiffCell({
  cleanValue,
  rawValue,
  changed,
  ruleName,
  mono = false,
}: {
  cleanValue: string
  rawValue: string
  changed: boolean
  ruleName: string
  mono?: boolean
}) {
  if (!changed) {
    return (
      <span className={cn(mono && 'font-mono text-xs tabular-nums whitespace-nowrap', 'text-text')}>
        {cleanValue}
      </span>
    )
  }

  return (
    <Tooltip
      content={
        <div className="space-y-1">
          <p className="font-bold text-amber m-0">{ruleName}</p>
          <p className="font-mono text-[11px] m-0">
            <span className="line-through text-text-faint">{rawValue}</span>{' '}
            <span className="text-text-dim">-&gt;</span>{' '}
            <span className="text-text font-semibold">{cleanValue}</span>
          </p>
        </div>
      }
    >
      <span
        tabIndex={0}
        className={cn(
          'inline-flex flex-wrap items-baseline gap-1.5 cursor-help',
          mono && 'font-mono text-xs tabular-nums',
        )}
      >
        <span className="line-through text-text-faint text-[11px] whitespace-nowrap">{rawValue}</span>
        <span className="rounded bg-amber/15 px-1.5 py-0.5 font-semibold text-amber whitespace-nowrap">
          {cleanValue}
        </span>
      </span>
    </Tooltip>
  )
}

interface StudentsSectionProps {
  rows: StudentRecord[]
  compareIds: [string, string]
  onPickCompare: (studentId: string) => void
}

export function StudentsSection({
  rows,
  compareIds,
  onPickCompare,
}: StudentsSectionProps) {
  const [search, setSearch] = useState('')
  const [teacherFilter, setTeacherFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [changedOnly, setChangedOnly] = useState(false)
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [mobileView, setMobileView] = useState<'clean' | 'raw'>('clean')

  const teachers = useMemo(() => {
    return Array.from(new Set(rows.map((r) => r.teacher))).sort()
  }, [rows])

  const changedCount = useMemo(
    () => rows.filter((r) => rowHasAnyChange(r)).length,
    [rows],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (teacherFilter !== 'all' && r.teacher !== teacherFilter) return false
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (changedOnly && !rowHasAnyChange(r)) return false
      if (flaggedOnly && r.flags.length === 0) return false
      if (q) {
        const hay = `${r.id} ${r.name} ${r.teacher} ${r.raw.teacher} ${r.phone_masked}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [rows, search, teacherFilter, statusFilter, changedOnly, flaggedOnly])

  return (
    <section aria-labelledby="students-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 id="students-heading" className="text-lg font-bold tracking-tight text-text m-0">
            Tabel Murid: Mentah vs Bersih
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-text-dim m-0">
            Sel yang diubah pembersih ditandai langsung (lama dicoret, baru disorot amber). Arahkan kursor untuk melihat aturan pembersihan yang aktif.
          </p>
        </div>

        {/* Mobile / Tablet segmented toggle */}
        <div
          role="tablist"
          aria-label="Pilih tampilan data murid"
          className="xl:hidden inline-flex rounded-pill border border-line-strong bg-bg-2 p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === 'raw'}
            onClick={() => setMobileView('raw')}
            className={cn(
              'min-h-[38px] px-4 rounded-pill text-xs font-bold transition-colors cursor-pointer',
              mobileView === 'raw' ? 'bg-amber text-ink' : 'text-text-dim hover:text-text',
            )}
          >
            Mentah
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === 'clean'}
            onClick={() => setMobileView('clean')}
            className={cn(
              'min-h-[38px] px-4 rounded-pill text-xs font-bold transition-colors cursor-pointer',
              mobileView === 'clean' ? 'bg-amber text-ink' : 'text-text-dim hover:text-text',
            )}
          >
            Bersih
          </button>
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px] max-w-[300px]">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, guru, atau ID..."
            aria-label="Cari nama, guru, atau ID murid"
            className="h-11 w-full rounded-pill border border-line-strong bg-bg-2 pl-10 pr-4 text-sm text-text placeholder:text-text-faint focus:border-amber focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter guru"
          value={teacherFilter}
          onChange={(e) => setTeacherFilter(e.target.value)}
          className="h-11 rounded-pill border border-line-strong bg-bg-2 px-4 text-xs font-semibold text-text cursor-pointer"
        >
          <option value="all">Semua guru</option>
          {teachers.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-11 rounded-pill border border-line-strong bg-bg-2 px-4 text-xs font-semibold text-text cursor-pointer"
        >
          <option value="all">Semua status</option>
          <option value="active">Aktif</option>
          <option value="paused">Cuti</option>
          <option value="stopped">Berhenti</option>
        </select>

        <button
          type="button"
          onClick={() => setChangedOnly((v) => !v)}
          aria-pressed={changedOnly}
          className={cn(
            'inline-flex items-center gap-1.5 min-h-[44px] rounded-pill border px-3.5 text-xs font-semibold transition-colors cursor-pointer',
            changedOnly
              ? 'border-amber/55 bg-amber/15 text-amber'
              : 'border-line-strong bg-bg-2 text-text-dim hover:text-text',
          )}
        >
          Hanya yang berubah ({changedCount})
        </button>

        <button
          type="button"
          onClick={() => setFlaggedOnly((v) => !v)}
          aria-pressed={flaggedOnly}
          className={cn(
            'inline-flex items-center gap-1.5 min-h-[44px] rounded-pill border px-3.5 text-xs font-semibold transition-colors cursor-pointer',
            flaggedOnly
              ? 'border-st-conflict/50 bg-st-conflict/14 text-st-conflict'
              : 'border-line-strong bg-bg-2 text-text-dim hover:text-text',
          )}
        >
          <Filter className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          Temuan ({rows.filter((r) => r.flags.length > 0).length})
        </button>

        <span className="ml-auto text-xs font-mono text-text-dim tabular-nums">
          {filtered.length}/{rows.length} baris
        </span>
      </div>

      {/* Desktop Side-by-Side RAW | CLEAN Table */}
      <Card className="hidden xl:block p-0 overflow-hidden">
        <div className="overflow-x-auto scroll-x-hint">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-bg-2/70">
                <th
                  colSpan={4}
                  className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim border-r border-line-strong"
                >
                  Data Mentah (CSV)
                </th>
                <th
                  colSpan={7}
                  className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-amber"
                >
                  Data Bersih + Diff Perubahan
                </th>
              </tr>
              <tr className="border-b border-line bg-bg-1 text-[11px] font-bold uppercase tracking-[0.06em] text-text-dim">
                <th className="px-3 py-2.5">Nama</th>
                <th className="px-3 py-2.5">No WA</th>
                <th className="px-3 py-2.5">Guru</th>
                <th className="px-3 py-2.5 border-r border-line-strong">Join</th>
                <th className="px-3 py-2.5">ID</th>
                <th className="px-3 py-2.5">No WA (K19)</th>
                <th className="px-3 py-2.5">Guru</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Sesi</th>
                <th className="px-3 py-2.5 min-w-[175px]">Join & Temuan</th>
                <th className="px-3 py-2.5 text-right">Banding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((row) => {
                const statusLabel = STATUS_LABEL[row.status] ?? row.status
                const teacherChanged = row.raw.teacher !== row.teacher
                const statusChanged = isStatusChanged(row.raw.status, row.status)
                const joinChanged = row.raw.join !== row.join
                const phoneChanged = isPhoneChanged(row.raw.phone, row.phone_masked)
                const inCompare = compareIds.includes(row.id)

                return (
                  <tr
                    key={row.id}
                    className={cn(
                      'transition-colors align-top',
                      inCompare ? 'bg-amber/[0.05]' : 'hover:bg-bg-3/45',
                    )}
                  >
                    {/* Raw columns */}
                    <td className="px-3 py-3 text-text-dim whitespace-nowrap">
                      {row.raw.name}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-text-faint whitespace-nowrap tabular-nums">
                      {row.raw.phone}
                    </td>
                    <td className="px-3 py-3 text-text-dim whitespace-nowrap">
                      {row.raw.teacher}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-text-dim whitespace-nowrap border-r border-line-strong tabular-nums">
                      {row.raw.join}
                    </td>

                    {/* Clean columns with inline cell diffs + rule tooltips */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <SourceKeyChip sourceId={row.id} />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <InlineDiffCell
                        cleanValue={row.phone_masked}
                        rawValue={row.raw.phone}
                        changed={phoneChanged}
                        ruleName="Normalisasi nomor HP -> format 08... (disamarkan K19)"
                        mono
                      />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <InlineDiffCell
                        cleanValue={row.teacher}
                        rawValue={row.raw.teacher}
                        changed={teacherChanged}
                        ruleName="Alias guru dinormalisasi dari teachers.yaml"
                      />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <InlineDiffCell
                        cleanValue={statusLabel}
                        rawValue={row.raw.status}
                        changed={statusChanged}
                        ruleName="Normalisasi ejaan & kapital status murid"
                      />
                    </td>
                    <td className="px-3 py-3 font-mono font-bold text-right tabular-nums text-text">
                      {row.sessions_left}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <InlineDiffCell
                          cleanValue={row.join}
                          rawValue={row.raw.join}
                          changed={joinChanged}
                          ruleName="Normalisasi format tanggal -> ISO YYYY-MM-DD"
                          mono
                        />
                        {row.flags.map((flag) => {
                          const meta = FLAG_META[flag] ?? { label: flag, tone: 'amber' as const }
                          return (
                            <Pill key={flag} tone={meta.tone} className="text-[11px] py-0">
                              {meta.label}
                            </Pill>
                          )
                        })}
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                      <Tooltip content={inCompare ? `${row.id} sedang dibandingkan` : `Bandingkan ${row.id}`}>
                        <button
                          type="button"
                          onClick={() => onPickCompare(row.id)}
                          aria-pressed={inCompare}
                          aria-label={inCompare ? `${row.id} sedang dibandingkan` : `Bandingkan ${row.id}`}
                          className={cn(
                            'inline-flex h-8 w-8 items-center justify-center rounded-[8px] border transition-colors cursor-pointer',
                            inCompare
                              ? 'border-amber/60 bg-amber/15 text-amber'
                              : 'border-line bg-bg-2 text-text-dim hover:text-text hover:border-line-strong',
                          )}
                        >
                          <GitCompareArrows className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </Tooltip>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mobile / Tablet Card List */}
      <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((row) => {
          const statusLabel = STATUS_LABEL[row.status] ?? row.status
          const isClean = mobileView === 'clean'
          const inCompare = compareIds.includes(row.id)

          return (
            <Card
              key={row.id}
              accent={inCompare ? 'amber' : 'none'}
              className="p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SourceKeyChip sourceId={row.id} />
                  <span className="font-bold text-sm text-text truncate">
                    {isClean ? row.name : row.raw.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Pill
                    tone={
                      row.status === 'active'
                        ? 'ok'
                        : row.status === 'paused'
                          ? 'amber'
                          : 'dim'
                    }
                  >
                    {isClean ? statusLabel : row.raw.status}
                  </Pill>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <span className="block text-[11px] text-text-dim">Guru</span>
                  {isClean ? (
                    <InlineDiffCell
                      cleanValue={row.teacher}
                      rawValue={row.raw.teacher}
                      changed={row.raw.teacher !== row.teacher}
                      ruleName="Alias guru dinormalisasi dari teachers.yaml"
                    />
                  ) : (
                    <span className="text-text-dim">{row.raw.teacher}</span>
                  )}
                </div>
                <div>
                  <span className="block text-[11px] text-text-dim">No WA</span>
                  <span className="font-mono text-text tabular-nums">
                    {isClean ? row.phone_masked : row.raw.phone}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-text-dim">Tanggal gabung</span>
                  {isClean ? (
                    <InlineDiffCell
                      cleanValue={row.join}
                      rawValue={row.raw.join}
                      changed={row.raw.join !== row.join}
                      ruleName="Normalisasi format tanggal -> ISO YYYY-MM-DD"
                      mono
                    />
                  ) : (
                    <span className="font-mono text-text-dim">{row.raw.join}</span>
                  )}
                </div>
                <div>
                  <span className="block text-[11px] text-text-dim">Sisa sesi</span>
                  <span className="font-mono font-bold text-text tabular-nums">
                    {row.sessions_left} sesi
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
                <div className="flex flex-wrap gap-1.5">
                  {row.flags.map((flag) => {
                    const meta = FLAG_META[flag] ?? { label: flag, tone: 'amber' as const }
                    return (
                      <Pill key={flag} tone={meta.tone} className="text-[11px]">
                        {meta.label}
                      </Pill>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onPickCompare(row.id)}
                  className={cn(
                    'inline-flex items-center gap-1 min-h-[36px] rounded-pill border px-3 text-xs font-semibold cursor-pointer',
                    inCompare
                      ? 'border-amber/60 bg-amber/15 text-amber'
                      : 'border-line-strong bg-bg-2 text-text-dim hover:text-text',
                  )}
                >
                  <GitCompareArrows className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  {inCompare ? 'Di panel banding' : 'Bandingkan'}
                </button>
              </div>
            </Card>
          )
        })}
      </div>
    </section>
  )
}
