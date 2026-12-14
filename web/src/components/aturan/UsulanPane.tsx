import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'motion/react'
import {
  FileText,
  ShieldCheck,
  Calendar,
  MessageSquareQuote,
  Check,
  X,
  CheckCircle2,
  Clock,
  Search,
} from 'lucide-react'
import { api } from '../../api/client'
import { SAMPLE_CHAT_12_DES } from '../../data/staticCatalog'
import type {
  ApproveProposalResponse,
  IgnoredChatLine,
  Proposal,
  ProposalOp,
} from '../../api/types'
import { cn, formatDateId } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Button, Card, Pill } from '../ui/Primitives'
import { WordDiff } from './WordDiff'
import { ApprovalImpactPanel } from './ApprovalImpactPanel'

const OP_LABELS: Record<ProposalOp, string> = {
  amend: 'Ubah isi',
  set_status: 'Tahan aturan',
  add: 'Tambah aturan',
  retire: 'Arsipkan aturan',
}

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
}

export function UsulanPane({ onApprovedRules, resetSignal }: UsulanPaneProps) {
  const reduceMotion = useReducedMotion()
  const [chatText, setChatText] = useState('')
  const [approverName, setApproverName] = useState('Dylan')
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [ignored, setIgnored] = useState<IgnoredChatLine[]>([])
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [impactsById, setImpactsById] = useState<Record<string, ApproveProposalResponse>>({})
  const [hasExtracted, setHasExtracted] = useState(false)

  // Clear local extraction state when demo is reset
  const [lastReset, setLastReset] = useState(resetSignal)
  if (resetSignal !== lastReset) {
    setLastReset(resetSignal)
    setProposals([])
    setIgnored([])
    setImpactsById({})
    setConfirmingId(null)
    setHasExtracted(false)
  }

  const extractMutation = useMutation({
    mutationFn: (chat: string) => api.extractProposals(chat),
    onSuccess: (data) => {
      setProposals(data.proposals)
      setIgnored(data.ignored)
      setHasExtracted(true)
    },
  })

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.approveProposal(id, approverName.trim() || 'Dylan'),
    onSuccess: (data, id) => {
      setConfirmingId(null)
      setProposals((prev) => prev.map((p) => (p.id === id ? data.proposal : p)))
      setImpactsById((prev) => ({ ...prev, [id]: data }))
      onApprovedRules(data.rules_changed, data.proposal.effective_from)
    },
  })

  const rejectMutation = useMutation({
    mutationFn: (id: string) => api.rejectProposal(id, approverName.trim() || 'Dylan'),
    onSuccess: (data, id) => {
      setConfirmingId(null)
      setProposals((prev) => prev.map((p) => (p.id === id ? data.proposal : p)))
    },
  })

  const anyApproved = proposals.some((p) => p.status === 'approved')
  const latestEffective =
    proposals
      .filter((p) => p.status === 'approved')
      .map((p) => p.effective_from)
      .sort()
      .pop() ??
    proposals.map((p) => p.effective_from).sort().pop() ??
    '2026-12-15'

  return (
    <section aria-labelledby="usulan-heading" className="min-w-0 space-y-5">
      <div>
        <h2 id="usulan-heading" className="text-[1.375rem] font-bold tracking-tight text-text m-0">
          Update dari Chat
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-text-dim m-0">
          Tempel potongan chat tim. Sistem memilah mana yang keputusan resmi dan mana yang obrolan biasa. Aturan baru hanya berlaku setelah disetujui.
        </p>
      </div>

      {/* Chat input card */}
      <Card className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="chat-excerpt-input"
            className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim"
          >
            Potongan chat grup
          </label>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setChatText(SAMPLE_CHAT_12_DES)}
          >
            <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
            Pakai contoh 12 Des
          </Button>
        </div>

        <textarea
          id="chat-excerpt-input"
          rows={7}
          value={chatText}
          onChange={(e) => setChatText(e.target.value)}
          placeholder="09.52 Head Sales: Boleh, ikut SOP trial aja..."
          className="w-full rounded-[14px] border border-line-strong bg-bg-2 p-3.5 font-mono text-xs leading-relaxed text-text placeholder:text-text-faint focus:border-amber focus:outline-none resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="approver-name" className="text-xs font-semibold text-text-dim">
              Disetujui oleh
            </label>
            <input
              id="approver-name"
              type="text"
              value={approverName}
              onChange={(e) => setApproverName(e.target.value)}
              className="h-9 w-36 rounded-pill border border-line-strong bg-bg-2 px-3 text-xs font-semibold text-text focus:border-amber focus:outline-none"
            />
          </div>

          <Button
            onClick={() => extractMutation.mutate(chatText)}
            disabled={!chatText.trim() || extractMutation.isPending}
          >
            <Search className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            {extractMutation.isPending ? 'Membaca chat...' : 'Cari usulan'}
          </Button>
        </div>

        {extractMutation.isError && (
          <p className="text-xs text-st-conflict m-0">
            Gagal membaca potongan chat. Periksa koneksi API dan coba lagi.
          </p>
        )}
      </Card>

      {/* Extracted Proposals */}
      {hasExtracted && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-amber m-0">
              Usulan perubahan ({proposals.length})
            </h3>
            <span className="text-xs text-text-dim">
              Perlu persetujuan manusia sebelum berlaku
            </span>
          </div>

          {proposals.length === 0 ? (
            <Card className="text-sm text-text-dim">
              Tidak ada usulan perubahan aturan yang memenuhi syarat wewenang dari chat ini.
            </Card>
          ) : (
            proposals.map((prop) => {
              const isApproved = prop.status === 'approved'
              const isRejected = prop.status === 'rejected'
              const isPending = prop.status === 'pending'
              const isConfirming = confirmingId === prop.id
              const impact = impactsById[prop.id]

              const diffFrom =
                prop.diff?.from ??
                (prop.op === 'set_status' ? 'status: active' : 'Teks aturan sebelumnya')
              const diffTo =
                prop.diff?.to ??
                (prop.new_text || (prop.new_status ? `status: ${prop.new_status}` : ''))

              return (
                <motion.div
                  key={prop.id}
                  layout={!reduceMotion}
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                >
                  <Card
                    accent={isApproved ? 'ok' : isPending ? 'amber' : 'none'}
                    className={cn(
                      'space-y-3.5 transition-all',
                      isRejected && 'opacity-60',
                    )}
                  >
                  {/* Top meta row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SourceKeyChip sourceId={prop.rule_id} />
                      <Pill tone="default">{OP_LABELS[prop.op] ?? prop.op}</Pill>
                    </div>

                    <Pill
                      tone={
                        isApproved ? 'ok' : isRejected ? 'dim' : 'amber'
                      }
                    >
                      {isApproved
                        ? `Disetujui (${prop.decided_by || approverName})`
                        : isRejected
                          ? 'Ditolak'
                          : 'Menunggu persetujuan'}
                    </Pill>
                  </div>

                  {/* Word-level diff */}
                  <WordDiff from={diffFrom} to={diffTo} />

                  {/* Evidence chat quote */}
                  <div className="rounded-[12px] border border-line bg-bg-2/70 p-3 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] text-text-dim">
                      <MessageSquareQuote
                        className="w-3.5 h-3.5 text-amber shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span className="font-mono font-bold text-text">
                        {prop.evidence.time}
                      </span>
                      <span className="font-semibold text-text">{prop.proposer}</span>
                    </div>
                    <p className="text-xs text-text-dim italic leading-relaxed m-0">
                      &ldquo;{prop.evidence.quote}&rdquo;
                    </p>
                  </div>

                  {/* Authority + Effective date + Rationale */}
                  <div className="space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="inline-flex items-center gap-1.5 text-ok font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        {prop.authority_ok
                          ? `${prop.proposer} berwenang untuk aturan ini`
                          : `${prop.proposer} tidak berwenang`}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-text-dim font-mono">
                        <Calendar className="w-3.5 h-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
                        Berlaku {formatDateId(prop.effective_from)}
                      </span>
                    </div>
                    <p className="text-text-dim leading-relaxed m-0">{prop.rationale}</p>
                  </div>

                  {/* Actions */}
                  {isPending && (
                    <div className="pt-1">
                      {isConfirming ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-amber/40 bg-amber/10 px-3.5 py-2.5">
                          <span className="text-xs font-semibold text-text">
                            Aturan baru berlaku setelah kamu setujui. Lanjut?
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              disabled={approveMutation.isPending}
                              onClick={() => approveMutation.mutate(prop.id)}
                            >
                              <Check className="w-3.5 h-3.5" strokeWidth={2} />
                              {approveMutation.isPending ? 'Menyetujui...' : 'Ya, setujui'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirmingId(null)}
                            >
                              Batal
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Button
                            size="sm"
                            onClick={() => setConfirmingId(prop.id)}
                            disabled={approveMutation.isPending || rejectMutation.isPending}
                          >
                            <Check className="w-3.5 h-3.5" strokeWidth={2} />
                            Setujui
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => rejectMutation.mutate(prop.id)}
                            disabled={approveMutation.isPending || rejectMutation.isPending}
                          >
                            <X className="w-3.5 h-3.5" strokeWidth={2} />
                            Tolak
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Moment of Approval: Impact Panel */}
                  {isApproved && impact && <ApprovalImpactPanel result={impact} />}
                  </Card>
                </motion.div>
              )
            })
          )}

          {/* Ignored lines list (struck through + margin note) */}
          {ignored.length > 0 && (
            <div className="space-y-3 border-t border-line pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim m-0">
                  Diabaikan ({ignored.length} baris)
                </h3>
                <span className="text-xs text-text-faint">
                  Dicoret beserta catatan alasan di kanan
                </span>
              </div>

              <div className="divide-y divide-line rounded-[14px] border border-line bg-bg-1 overflow-hidden">
                {ignored.map((line, i) => (
                  <div
                    key={`${line.time}-${i}`}
                    className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-3 p-3.5 items-start"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-text-faint">{line.time}</span>
                        <span className="font-semibold text-text-dim">{line.speaker}</span>
                      </div>
                      <p className="font-mono text-xs text-text-faint line-through decoration-text-faint/60 m-0 break-words">
                        &ldquo;{line.text}&rdquo;
                      </p>
                    </div>

                    <div className="sm:border-l sm:border-line sm:pl-3.5 space-y-1.5 min-w-0">
                      <Pill tone="dim" className="text-[11px] py-0">
                        {IGNORED_REASON_LABELS[line.reason] ?? line.reason}
                      </Pill>
                      <p className="text-xs text-text-dim m-0 leading-relaxed">
                        {line.explanation}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom lifecycle timeline */}
      <Card className="p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-dim mb-3 m-0">
          Alur berlakunya aturan
        </p>
        <ol className="grid grid-cols-3 gap-2 list-none m-0 p-0 text-xs">
          <li className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1.5 font-bold text-amber">
              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              Pending
            </span>
            <span className="text-[11px] text-text-dim">
              Usulan terbaca dari chat
            </span>
          </li>
          <li className="flex flex-col gap-1">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 font-bold',
                anyApproved ? 'text-ok' : 'text-text-dim',
              )}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              Disetujui
            </span>
            <span className="text-[11px] text-text-dim">
              {anyApproved ? `Oleh ${approverName}` : 'Menunggu klik Setujui'}
            </span>
          </li>
          <li className="flex flex-col gap-1">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 font-bold',
                anyApproved ? 'text-text' : 'text-text-dim',
              )}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0 text-amber" strokeWidth={2} aria-hidden="true" />
              Berlaku
            </span>
            <span className="text-[11px] font-mono text-text-dim">
              Mulai {formatDateId(latestEffective)}
            </span>
          </li>
        </ol>
      </Card>
    </section>
  )
}
