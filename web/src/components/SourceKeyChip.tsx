import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, Clock, CheckCircle2 } from 'lucide-react'
import { api } from '../api/client'
import { STATIC_RULES } from '../data/staticCatalog'
import type { PaymentRecord, RuleRecord, StudentRecord } from '../api/types'
import { formatDateId, formatDateTimeId, formatRupiah } from '../lib/format'
import { KeyChip } from './ui/KeyChip'
import { AdaptiveOverlay } from './ui/Overlay'
import { Pill } from './ui/Primitives'

const FLAG_LABELS: Record<string, string> = {
  duplicate_name: 'Nama kembar',
  single_word_name: 'Nama 1 kata (K02)',
  phone_length_unusual: 'Nomor 11 digit',
  date_ambiguous_dmy: 'Tanggal bisa DD/MM atau MM/DD',
  teacher_unknown: 'Guru tidak dikenal',
}

const STUDENT_STATUS_LABEL: Record<string, string> = {
  active: 'Aktif',
  paused: 'Cuti',
  stopped: 'Berhenti',
}

const MATCH_CLASS_META: Record<string, { label: string; tone: 'ok' | 'amber' | 'conflict' | 'dim' }> = {
  confident: { label: 'Yakin', tone: 'ok' },
  weak: { label: 'Lemah', tone: 'amber' },
  ambiguous: { label: 'Ambigu', tone: 'conflict' },
  none: { label: 'Tidak cocok', tone: 'dim' },
}

function RuleSourceBody({ rule }: { rule: RuleRecord }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <KeyChip sourceId={rule.id} interactive={false} />
        <Pill tone="dim">{rule.domain}</Pill>
        <span className="text-xs text-text-dim">
          {rule.source} · {formatDateId(rule.date)}
        </span>
      </div>

      {rule.annotation && (
        <div className="rounded-[10px] border border-amber/30 bg-amber/10 px-3 py-2 text-xs text-amber font-semibold">
          {rule.annotation}
        </div>
      )}

      <p className="text-sm text-text leading-relaxed">{rule.text}</p>

      {rule.versions && rule.versions.length > 1 && (
        <div className="border-t border-line pt-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim mb-2">
            Riwayat versi
          </p>
          <ol className="space-y-2 border-l border-line-strong pl-3 ml-1">
            {rule.versions.map((v, idx) => (
              <li key={`${v.effective_from}-${idx}`} className="relative text-xs">
                <span
                  className="absolute -left-[16.5px] top-1.5 h-2 w-2 rounded-full bg-amber"
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-text font-semibold">
                    {formatDateId(v.effective_from)}
                  </span>
                  <Pill tone={v.status === 'active' ? 'ok' : 'amber'}>
                    {v.status === 'active' ? 'Berlaku' : v.status === 'on_hold' ? 'Ditahan' : v.status}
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
                <p className="mt-1 text-text-dim leading-relaxed">{v.text}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

function StudentDiffRow({
  label,
  cleanValue,
  rawValue,
  mono = false,
}: {
  label: string
  cleanValue: string
  rawValue?: string
  mono?: boolean
}) {
  const changed = rawValue !== undefined && rawValue !== cleanValue
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 border-b border-line last:border-b-0 text-xs">
      <span className="text-text-dim shrink-0">{label}</span>
      <div className="text-right">
        {changed && (
          <span className="mr-2 text-text-faint line-through font-mono text-[11px]">
            {rawValue}
          </span>
        )}
        <span className={mono ? 'font-mono text-text font-semibold' : 'text-text font-semibold'}>
          {cleanValue}
        </span>
      </div>
    </div>
  )
}

function StudentSourceBody({ student }: { student: StudentRecord }) {
  const statusLabel = STUDENT_STATUS_LABEL[student.status] ?? student.status
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <KeyChip sourceId={student.id} interactive={false} />
          <span className="text-sm font-bold text-text">{student.name}</span>
        </div>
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
      </div>

      <div className="rounded-[12px] border border-line bg-bg-2/70 px-3 py-1">
        <StudentDiffRow
          label="No WA"
          cleanValue={student.phone_masked}
          rawValue={student.raw?.phone}
          mono
        />
        <StudentDiffRow
          label="Guru"
          cleanValue={student.teacher}
          rawValue={student.raw?.teacher}
        />
        <StudentDiffRow
          label="Status"
          cleanValue={statusLabel}
          rawValue={student.raw?.status}
        />
        <StudentDiffRow
          label="Sisa sesi"
          cleanValue={`${student.sessions_left} sesi`}
          mono
        />
        <StudentDiffRow
          label="Tanggal gabung"
          cleanValue={student.join}
          rawValue={student.raw?.join}
          mono
        />
      </div>

      {student.flags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {student.flags.map((flag) => (
            <Pill key={flag} tone="conflict">
              {FLAG_LABELS[flag] ?? flag}
            </Pill>
          ))}
        </div>
      )}
    </div>
  )
}

function PaymentSourceBody({ payment }: { payment: PaymentRecord }) {
  const matchMeta = MATCH_CLASS_META[payment.match] ?? MATCH_CLASS_META.none
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <KeyChip sourceId={payment.id} interactive={false} />
          <span className="text-sm font-bold text-text">{payment.payer}</span>
        </div>
        <Pill tone={matchMeta.tone}>{matchMeta.label}</Pill>
      </div>

      <div className="rounded-[12px] border border-line bg-bg-2/70 px-3 py-2 text-xs space-y-1.5">
        <div className="flex justify-between gap-3">
          <span className="text-text-dim">Tanggal</span>
          <span className="font-mono text-text">{formatDateId(payment.date)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-text-dim">Nominal</span>
          <span className="font-mono font-bold text-amber tabular-nums">
            {formatRupiah(payment.amount)}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-text-dim">Berita transfer</span>
          <span className="text-text text-right font-mono">
            {payment.note || '(kosong)'}
          </span>
        </div>
      </div>

      {payment.candidates.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim">
            Kandidat cocok
          </p>
          {payment.candidates.map((cand) => (
            <div
              key={cand.student_id}
              className="rounded-[12px] border border-line bg-bg-2/50 p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <KeyChip sourceId={cand.student_id} interactive={false} />
                <span className="font-mono text-xs font-bold text-text tabular-nums">
                  skor {Math.round(cand.score * 100)}%
                </span>
              </div>
              <ul className="space-y-1 text-xs text-text-dim list-none m-0 p-0">
                {cand.reasons.map((r, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-amber shrink-0 mt-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function useSource(sourceId: string, asOf: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['source', sourceId, asOf ?? ''],
    queryFn: async () => {
      try {
        return await api.getSource(sourceId, asOf)
      } catch (err) {
        const cleanId = sourceId.toUpperCase()
        if (cleanId.startsWith('K')) {
          const fallback = STATIC_RULES.find((r) => r.id === cleanId)
          if (fallback) return { kind: 'rule' as const, data: fallback }
        }
        throw err
      }
    },
    enabled,
    staleTime: 60_000,
    retry: 0,
  })
}

/** Loading, error and body states for one source id; used by the popover and the evidence panel. */
export function SourceDetail({ sourceId, asOf, enabled = true }: { sourceId: string; asOf?: string; enabled?: boolean }) {
  const sourceQuery = useSource(sourceId, asOf, enabled)
  return (
    <>
      {sourceQuery.isLoading && (
        <div className="flex items-center gap-2 py-4 text-xs text-text-dim">
          <Clock className="w-4 h-4 animate-spin text-amber" strokeWidth={1.75} />
          <span>Memuat sumber {sourceId}...</span>
        </div>
      )}

      {sourceQuery.isError && (
        <div className="flex items-start gap-2 rounded-[12px] border border-st-conflict/35 bg-st-conflict/10 p-3 text-xs text-st-conflict">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
          <span>Sumber {sourceId} tidak dapat dimuat.</span>
        </div>
      )}

      {sourceQuery.data?.kind === 'rule' && <RuleSourceBody rule={sourceQuery.data.data} />}
      {sourceQuery.data?.kind === 'student' && <StudentSourceBody student={sourceQuery.data.data} />}
      {sourceQuery.data?.kind === 'payment' && <PaymentSourceBody payment={sourceQuery.data.data} />}
    </>
  )
}

interface SourceKeyChipProps {
  sourceId: string
  asOf?: string
  className?: string
}

export function SourceKeyChip({ sourceId, asOf, className }: SourceKeyChipProps) {
  const [open, setOpen] = useState(false)

  const titlePrefix = sourceId.toUpperCase().startsWith('K')
    ? 'Aturan'
    : sourceId.toUpperCase().startsWith('M')
      ? 'Data Murid'
      : 'Data Pembayaran'

  return (
    <AdaptiveOverlay
      open={open}
      onOpenChange={setOpen}
      title={`${titlePrefix} ${sourceId}`}
      trigger={<KeyChip sourceId={sourceId} className={className} />}
    >
      <SourceDetail sourceId={sourceId} asOf={asOf} enabled={open} />
    </AdaptiveOverlay>
  )
}
