import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Calendar, CheckCircle2, Clock, FileText, Search } from 'lucide-react'
import { api } from '../../api/client'
import { SAMPLE_CHATS } from '../../data/staticCatalog'
import type { ApproveProposalResponse, IgnoredChatLine, Proposal } from '../../api/types'
import { cn, formatDateId, formatDateTimeId } from '../../lib/format'
import { Button, Card, Pill } from '../ui/Primitives'
import { ActorPicker } from './ActorPicker'
import { ProposalInbox, type InboxTab } from './ProposalInbox'

const IGNORED_REASON_LABELS: Record<string, string> = {
  chatter: 'Obrolan biasa',
  acknowledgement: 'Konfirmasi',
  question_not_decision: 'Pertanyaan, bukan keputusan',
  no_authority: 'Tidak berwenang',
  deferred_to_meeting: 'Ditunda ke rapat',
  already_covered: 'Sudah tercakup',
}

interface UsulanPaneProps {
  onApprovedRules: (ruleIds: string[], effectiveFrom: string) => void
  resetSignal: number
  /** rule id -> domain, used to preview who may approve before the server checks. */
  domainByRule: Record<string, string>
}

export function UsulanPane({ onApprovedRules, resetSignal, domainByRule }: UsulanPaneProps) {
  const queryClient = useQueryClient()
  const [chatText, setChatText] = useState('')
  const [extractNote, setExtractNote] = useState('')
  const [actorName, setActorName] = useState('Head Sales')
  const [tab, setTab] = useState<InboxTab>('pending')
  const [ignored, setIgnored] = useState<IgnoredChatLine[]>([])
  const [impactsById, setImpactsById] = useState<Record<string, ApproveProposalResponse>>({})

  const proposalsQuery = useQuery({
    queryKey: ['proposals'],
    queryFn: () => api.getProposals(),
    retry: 0,
  })
  const peopleQuery = useQuery({
    queryKey: ['people'],
    queryFn: () => api.getPeople(),
    staleTime: Infinity,
    retry: 0,
  })
  const proposals = proposalsQuery.data?.proposals ?? []
  const people = peopleQuery.data?.people ?? []
  const actor = people.find((p) => p.name === actorName)

  // Demo reset: drop session-only state and reload the stored inbox
  useEffect(() => {
    setIgnored([])
    setImpactsById({})
    setTab('pending')
    void queryClient.invalidateQueries({ queryKey: ['proposals'] })
  }, [resetSignal, queryClient])

  const refreshInbox = () => queryClient.invalidateQueries({ queryKey: ['proposals'] })

  const extractMutation = useMutation({
    mutationFn: (chat: string) => api.extractProposals(chat),
    onSuccess: (data) => {
      setIgnored(data.ignored)
      const known = data.proposals.filter((p) => p.already_known).length
      setExtractNote(
        data.proposals.length === 0
          ? 'Tidak ada keputusan berwenang di chat ini.'
          : `Ditemukan ${data.proposals.length} usulan${known ? `, ${known} sudah ada di antrean` : ''}.`,
      )
      setTab('pending')
      void refreshInbox()
    },
  })

  const handleApproved = (result: ApproveProposalResponse) => {
    setImpactsById((prev) => ({ ...prev, [result.proposal.id]: result }))
    setTab('approved')
    void refreshInbox()
    onApprovedRules(result.rules_changed, result.proposal.effective_from)
  }

  const handleRejected = (_proposal: Proposal) => {
    setTab('rejected')
    void refreshInbox()
  }

  const latestApproved = proposals
    .filter((p) => p.status === 'approved')
    .sort((a, b) => (b.decided_at || '').localeCompare(a.decided_at || ''))[0]
  const anyApproved = !!latestApproved
  const nextEffective =
    latestApproved?.effective_from ??
    proposals
      .filter((p) => p.status === 'pending')
      .map((p) => p.effective_from)
      .sort()[0]

  return (
    <section aria-labelledby="usulan-heading" className="min-w-0 space-y-5">
      <div>
        <h2 id="usulan-heading" className="m-0 text-[1.375rem] font-bold tracking-tight text-text">
          Update dari Chat
        </h2>
        <p className="mt-1 m-0 text-xs text-text-dim sm:text-sm">
          Tempel potongan chat tim. Sistem memilah mana keputusan resmi dan mana obrolan biasa. Aturan baru
          hanya berlaku setelah orang yang berwenang menyetujuinya.
        </p>
      </div>

      <Card className="space-y-3.5">
        <label
          htmlFor="chat-excerpt-input"
          className="block text-xs font-bold uppercase tracking-[0.08em] text-text-dim"
        >
          Potongan chat grup
        </label>

        <div className="space-y-1.5">
          <p className="m-0 text-[11px] text-text-faint">
            Klik satu contoh: chat langsung dibaca dan usulannya muncul di antrean.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {SAMPLE_CHATS.map((s) => {
              const active = chatText === s.chat
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={extractMutation.isPending}
                  onClick={() => {
                    setChatText(s.chat)
                    extractMutation.mutate(s.chat)
                  }}
                  aria-pressed={active}
                  className={cn(
                    'flex flex-col items-start gap-0.5 rounded-[12px] border px-3 py-2 text-left transition-colors cursor-pointer',
                    active
                      ? 'border-amber/60 bg-amber/[0.08]'
                      : 'border-line bg-bg-2/50 hover:border-line-strong',
                  )}
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold text-text">
                    <FileText className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} />
                    {s.label}
                  </span>
                  <span className="text-[11px] leading-snug text-text-dim">{s.hint}</span>
                </button>
              )
            })}
          </div>
        </div>

        <textarea
          id="chat-excerpt-input"
          rows={6}
          value={chatText}
          onChange={(e) => setChatText(e.target.value)}
          placeholder="09.52 Head Sales: Boleh, ikut SOP trial aja..."
          className="w-full resize-y rounded-[14px] border border-line-strong bg-bg-2 p-3.5 font-mono text-xs leading-relaxed text-text placeholder:text-text-faint focus:border-amber focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 max-w-[34ch] text-[11px] leading-snug text-text-faint">
            Nama pembicara di chat menentukan wewenang. Ganti jadi Admin A, dan baris itu diabaikan.
          </p>
          <Button
            onClick={() => extractMutation.mutate(chatText)}
            disabled={!chatText.trim() || extractMutation.isPending}
          >
            <Search className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {extractMutation.isPending ? 'Membaca chat...' : 'Cari usulan'}
          </Button>
        </div>

        {extractMutation.isError && (
          <p className="m-0 text-xs text-st-conflict">
            {extractMutation.error?.message || 'Gagal membaca potongan chat. Periksa koneksi API dan coba lagi.'}
          </p>
        )}

        {extractNote && !extractMutation.isError && !extractMutation.isPending && (
          <p role="status" className="m-0 text-xs font-semibold text-text-dim">
            {extractNote}
          </p>
        )}
      </Card>

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="m-0 text-xs font-bold uppercase tracking-[0.08em] text-amber">Antrean usulan</h3>
          <span className="text-xs text-text-dim">Perlu persetujuan manusia sebelum berlaku</span>
        </div>

        {people.length > 0 && (
          <Card className="p-4">
            <ActorPicker people={people} actor={actorName} onChange={setActorName} />
          </Card>
        )}

        <ProposalInbox
          proposals={proposals}
          people={people}
          actor={actor}
          domainByRule={domainByRule}
          impactsById={impactsById}
          tab={tab}
          onTabChange={setTab}
          onApproved={handleApproved}
          onRejected={handleRejected}
        />
      </div>

      {ignored.length > 0 && (
        <div className="space-y-3 border-t border-line pt-5">
          <div className="flex items-center justify-between">
            <h3 className="m-0 text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
              Diabaikan ({ignored.length} baris)
            </h3>
            <span className="text-xs text-text-faint">Dicoret beserta catatan alasan di kanan</span>
          </div>

          <div className="divide-y divide-line overflow-hidden rounded-[14px] border border-line bg-bg-1">
            {ignored.map((line, i) => (
              <div
                key={`${line.time}-${i}`}
                className="grid grid-cols-1 items-start gap-3 p-3.5 sm:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono text-text-faint">{line.time}</span>
                    <span className="font-semibold text-text-dim">{line.speaker}</span>
                  </div>
                  <p className="m-0 break-words font-mono text-xs text-text-faint line-through decoration-text-faint/60">
                    &ldquo;{line.text}&rdquo;
                  </p>
                </div>

                <div className="min-w-0 space-y-1.5 sm:border-l sm:border-line sm:pl-3.5">
                  <Pill tone="dim" className="py-0 text-[11px]">
                    {IGNORED_REASON_LABELS[line.reason] ?? line.reason}
                  </Pill>
                  <p className="m-0 text-xs leading-relaxed text-text-dim">{line.explanation}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Card className="p-4">
        <p className="m-0 mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim">
          Alur berlakunya aturan
        </p>
        <ol className="m-0 grid list-none grid-cols-3 gap-2 p-0 text-xs">
          <li className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1.5 font-bold text-amber">
              <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              Pending
            </span>
            <span className="text-[11px] text-text-dim">Usulan terbaca dari chat</span>
          </li>
          <li className="flex flex-col gap-1">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 font-bold',
                anyApproved ? 'text-ok' : 'text-text-dim',
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              Disetujui
            </span>
            <span className="text-[11px] text-text-dim">
              {latestApproved
                ? `${latestApproved.decided_by}, ${formatDateTimeId(latestApproved.decided_at ?? '')}`
                : 'Menunggu klik Setujui'}
            </span>
          </li>
          <li className="flex flex-col gap-1">
            <span
              className={cn('inline-flex items-center gap-1.5 font-bold', anyApproved ? 'text-text' : 'text-text-dim')}
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 text-amber" strokeWidth={2} aria-hidden="true" />
              Berlaku
            </span>
            <span className="font-mono text-[11px] text-text-dim">
              {nextEffective ? `Mulai ${formatDateId(nextEffective)}` : 'Belum ada tanggal'}
            </span>
          </li>
        </ol>
      </Card>
    </section>
  )
}
