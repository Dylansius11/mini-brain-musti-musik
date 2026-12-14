import { useMemo, useState } from 'react'
import { Search, Filter } from 'lucide-react'
import type { StudentRecord } from '../../api/types'
import { cn } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Card, Pill } from '../ui/Primitives'
import { Tooltip } from '../ui/Overlay'

const FLAG_META: Record<string, { label: string; tone: 'conflict' | 'amber' | 'ambiguous' }> = {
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

function isStatusChanged(rawStatus: string, cleanStatus: string): boolean {
  const cleanLabel = STATUS_LABEL[cleanStatus] ?? cleanStatus
  return rawStatus !== cleanLabel
}

function isPhoneChanged(rawPhone: string, cleanMasked: string): boolean {
  // Raw phone in CSV had +62, spaces, hyphens, etc. Masked format differs when punctuation/length changed
  return rawPhone !== cleanMasked && /[+\-\s]/.test(rawPhone)
}

function ChangedCell({
  value,
  rawValue,
  changed,
  mono = false,
}: {
  value: string
  rawValue: string
  changed: boolean
  mono?: boolean
}) {
  if (!changed) {
    return (
      <span className={cn(mono && 'font-mono text-xs tabular-nums', 'text-text')}>
        {value}
      </span>
    )
  }

  return (
    <Tooltip content={`Asli: ${rawValue} -> ${value}`}>
      <span
        tabIndex={0}
        className={cn(
          'inline-block border-b border-dashed border-amber pb-[1px] text-text cursor-help',
          mono && 'font-mono text-xs tabular-nums',
        )}
      >
        {value}
      </span>
    </Tooltip>
  )
}

interface StudentsSectionProps {
  rows: StudentRecord[]
}

export function StudentsSection({ rows }: StudentsSectionProps) {
  const [search, setSearch] = useState('')
  const [teacherFilter, setTeacherFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [mobileView, setMobileView] = useState<'clean' | 'raw'>('clean')

  const teachers = useMemo(() => {
    const unique = Array.from(new Set(rows.map((r) => r.teacher)))
    return unique.sort()
  }, [rows])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (teacherFilter !== 'all' && r.teacher !== teacherFilter) return false
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (flaggedOnly && r.flags.length === 0) return false
      if (q) {
        const hay = `${r.id} ${r.name} ${r.teacher} ${r.raw.teacher} ${r.phone_masked}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [rows, search, teacherFilter, statusFilter, flaggedOnly])

  return (
    <section aria-labelledby="students-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 id="students-heading" className="text-[1.375rem] font-bold tracking-tight text-text m-0">
            Data Murid: Mentah vs Bersih
          </h2>
          <p className="mt-1 text-sm text-text-dim m-0">
            Setiap baris mentah disejajarkan dengan hasil pembersihan. Garis bawah amber menandakan nilai yang dinormalisasi.
          </p>
        </div>

        {/* Mobile / Tablet segmented toggle */}
        <div
          role="tablist"
          aria-label="Pilih tampilan data murid"
          className="lg:hidden inline-flex rounded-pill border border-line-strong bg-bg-2 p-1 self-start"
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
        <div className="relative flex-1 min-w-[200px] max-w-[320px]">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau ID murid..."
            aria-label="Cari nama atau ID murid"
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
          onClick={() => setFlaggedOnly((v) => !v)}
          aria-pressed={flaggedOnly}
          className={cn(
            'inline-flex items-center gap-1.5 min-h-[44px] rounded-pill border px-3.5 text-xs font-semibold transition-colors cursor-pointer',
            flaggedOnly
              ? 'border-amber/50 bg-amber/15 text-amber'
              : 'border-line-strong bg-bg-2 text-text-dim hover:text-text',
          )}
        >
          <Filter className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          Hanya temuan ({rows.filter((r) => r.flags.length > 0).length})
        </button>

        <span className="ml-auto text-xs font-mono text-text-dim tabular-nums">
          {filtered.length}/{rows.length} baris
        </span>
      </div>

      {/* Desktop Side-by-Side Table */}
      <Card className="hidden lg:block p-0 overflow-hidden">
        <div className="overflow-x-auto scroll-x-hint">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-bg-2/70">
                <th
                  colSpan={5}
                  className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim border-r border-line-strong"
                >
                  Data Mentah (CSV)
                </th>
                <th
                  colSpan={7}
                  className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-amber"
                >
                  Data Bersih (Dipakai Sistem)
                </th>
              </tr>
              <tr className="border-b border-line bg-bg-1 text-[11px] font-bold uppercase tracking-[0.06em] text-text-dim">
                <th className="px-3 py-2.5">Nama</th>
                <th className="px-3 py-2.5">No WA</th>
                <th className="px-3 py-2.5">Guru</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 border-r border-line-strong">Join</th>
                <th className="px-3 py-2.5">ID</th>
                <th className="px-3 py-2.5">Nama</th>
                <th className="px-3 py-2.5">No WA</th>
                <th className="px-3 py-2.5">Guru</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Sesi</th>
                <th className="px-3 py-2.5">Join & Temuan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((row) => {
                const statusLabel = STATUS_LABEL[row.status] ?? row.status
                const teacherChanged = row.raw.teacher !== row.teacher
                const statusChanged = isStatusChanged(row.raw.status, row.status)
                const joinChanged = row.raw.join !== row.join
                const phoneChanged = isPhoneChanged(row.raw.phone, row.phone_masked)

                return (
                  <tr
                    key={row.id}
                    className="hover:bg-bg-3/50 transition-colors align-top"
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
                    <td className="px-3 py-3 text-text-dim whitespace-nowrap">
                      {row.raw.status}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-text-dim whitespace-nowrap border-r border-line-strong tabular-nums">
                      {row.raw.join}
                    </td>

                    {/* Clean columns */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <SourceKeyChip sourceId={row.id} />
                    </td>
                    <td className="px-3 py-3 font-semibold text-text whitespace-nowrap">
                      {row.name}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <ChangedCell
                        value={row.phone_masked}
                        rawValue={row.raw.phone}
                        changed={phoneChanged}
                        mono
                      />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <ChangedCell
                        value={row.teacher}
                        rawValue={row.raw.teacher}
                        changed={teacherChanged}
                      />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <ChangedCell
                        value={statusLabel}
                        rawValue={row.raw.status}
                        changed={statusChanged}
                      />
                    </td>
                    <td className="px-3 py-3 font-mono font-bold text-right tabular-nums text-text">
                      {row.sessions_left}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ChangedCell
                          value={row.join}
                          rawValue={row.raw.join}
                          changed={joinChanged}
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
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mobile / Tablet Card List */}
      <div className="lg:hidden space-y-3">
        {filtered.map((row) => {
          const statusLabel = STATUS_LABEL[row.status] ?? row.status
          const isClean = mobileView === 'clean'

          return (
            <Card key={row.id} className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SourceKeyChip sourceId={row.id} />
                  <span className="font-bold text-sm text-text truncate">
                    {isClean ? row.name : row.raw.name}
                  </span>
                </div>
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

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <span className="block text-[11px] text-text-dim">Guru</span>
                  {isClean ? (
                    <ChangedCell
                      value={row.teacher}
                      rawValue={row.raw.teacher}
                      changed={row.raw.teacher !== row.teacher}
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
                    <ChangedCell
                      value={row.join}
                      rawValue={row.raw.join}
                      changed={row.raw.join !== row.join}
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

              {row.flags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-line">
                  {row.flags.map((flag) => {
                    const meta = FLAG_META[flag] ?? { label: flag, tone: 'amber' as const }
                    return (
                      <Pill key={flag} tone={meta.tone} className="text-[11px]">
                        {meta.label}
                      </Pill>
                    )
                  })}
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </section>
  )
}
