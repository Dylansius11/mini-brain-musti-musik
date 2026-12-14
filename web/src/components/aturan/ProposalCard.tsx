import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  Calendar,
  Check,
  CheckCircle2,
  Lock,
  MessageSquareQuote,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react'
import { api } from '../../api/client'
import {
  canPersonDecide,
  type ApproveProposalResponse,
  type Person,
  type Proposal,
  type ProposalOp,
} from '../../api/types'
import { cn, formatDateId, formatDateTimeId } from '../../lib/format'
import { SourceKeyChip } from '../SourceKeyChip'
import { Button, Card, Pill } from '../ui/Primitives'
import { ApprovalImpactPanel } from './ApprovalImpactPanel'
import { WordDiff } from './WordDiff'

const OP_LABELS: Record<ProposalOp, string> = {
  amend: 'Ubah isi',
  set_status: 'Tahan aturan',
  add: 'Tambah aturan',
  retire: 'Arsipkan aturan',
}

interface ProposalCardProps {
  proposal: Proposal
  people: Person[]
  actor: Person | undefined
  /** Domain of the rule the proposal touches, e.g. "trial". */
  domain: string | undefined
  impact: ApproveProposalResponse | undefined
  onApproved: (result: ApproveProposalResponse) => void
  onRejected: (proposal: Proposal) => void
}

export function ProposalCard({
  proposal,
  people,
  actor,
  domain,
  impact,
  onApproved,
  onRejected,
}: ProposalCardProps) {
  const [confirming, setConfirming] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')

  const approve = useMutation({
    mutationFn: () => api.approveProposal(proposal.id, actor?.name ?? ''),
    onSuccess: (data) => {
      setConfirming(false)
      onApproved(data)
    },
  })
  const reject = useMutation({
    mutationFn: () => api.rejectProposal(proposal.id, actor?.name ?? '', reason.trim()),
    onSuccess: (data) => {
      setRejecting(false)
      onRejected(data.proposal)
    },
  })

  const isPending = proposal.status === 'pending'
  const isApproved = proposal.status === 'approved'
  const isRejected = proposal.status === 'rejected'
  const busy = approve.isPending || reject.isPending

  const needed = proposal.op === 'add' ? undefined : domain
  const mayDecide = canPersonDecide(actor, needed)
  const allowedNames = people.filter((p) => canPersonDecide(p, needed)).map((p) => p.name)
  const blockedText = actor
    ? `${actor.name} tidak berwenang untuk aturan ${needed ?? 'baru'}. Yang boleh: ${allowedNames.join(', ') || 'tidak ada'}.`
    : 'Pilih siapa yang bertindak.'

  const diffFrom =
    proposal.diff?.from ?? (proposal.op === 'set_status' ? 'status: active' : 'Teks aturan sebelumnya')
  const diffTo =
    proposal.diff?.to ??
    (proposal.new_text || (proposal.new_status ? `status: ${proposal.new_status}` : ''))

  const serverError = (approve.error ?? reject.error)?.message

  return (
    <Card
      accent={isApproved ? 'ok' : isPending ? 'amber' : 'none'}
      className={cn('space-y-3.5', isRejected && 'opacity-80')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SourceKeyChip sourceId={proposal.rule_id} />
          <Pill tone="default">{OP_LABELS[proposal.op] ?? proposal.op}</Pill>
          {domain && <Pill tone="dim">{domain}</Pill>}
        </div>
        <Pill tone={isApproved ? 'ok' : isRejected ? 'dim' : 'amber'}>
          {isApproved ? 'Disetujui' : isRejected ? 'Ditolak' : 'Menunggu persetujuan'}
        </Pill>
      </div>

      <WordDiff from={diffFrom} to={diffTo} />

      <div className="rounded-[12px] border border-line bg-bg-2/70 p-3 space-y-1">
        <div className="flex items-center gap-2 text-[11px] text-text-dim">
          <MessageSquareQuote className="w-3.5 h-3.5 text-amber shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-mono font-bold text-text">{proposal.evidence.time}</span>
          <span className="font-semibold text-text">{proposal.proposer}</span>
        </div>
        <p className="m-0 text-xs italic leading-relaxed text-text-dim">
          &ldquo;{proposal.evidence.quote}&rdquo;
        </p>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 font-semibold',
              proposal.authority_ok ? 'text-ok' : 'text-st-conflict',
            )}
          >
            <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            {proposal.authority_ok
              ? `${proposal.proposer} berwenang untuk aturan ini`
              : `${proposal.proposer} tidak berwenang`}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-text-dim">
            <Calendar className="w-3.5 h-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
            Berlaku {formatDateId(proposal.effective_from)}
          </span>
        </div>
        <p className="m-0 leading-relaxed text-text-dim">{proposal.rationale}</p>
        {proposal.created_at && (
          <p className="m-0 text-[11px] text-text-faint">
            Dibaca dari chat {formatDateTimeId(proposal.created_at)}
          </p>
        )}
      </div>

      {isPending && (
        <div className="space-y-2.5 pt-1">
          {!mayDecide && (
            <p
              id={`blocked-${proposal.id}`}
              className="m-0 flex items-start gap-2 rounded-[12px] border border-st-conflict/35 bg-st-conflict/10 px-3 py-2 text-xs text-text"
            >
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-st-conflict" strokeWidth={1.75} aria-hidden="true" />
              {blockedText}
            </p>
          )}

          {confirming ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-amber/40 bg-amber/10 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-text">
                Aturan berlaku mulai {formatDateId(proposal.effective_from)}. Setujui sebagai {actor?.name}?
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate()}>
                  <Check className="w-3.5 h-3.5" strokeWidth={2} />
                  {approve.isPending ? 'Menyetujui...' : 'Ya, setujui'}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                  Batal
                </Button>
              </div>
            </div>
          ) : rejecting ? (
            <form
              className="space-y-2 rounded-[14px] border border-line-strong bg-bg-2/70 p-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (reason.trim().length >= 3) reject.mutate()
              }}
            >
              <label htmlFor={`reason-${proposal.id}`} className="block text-xs font-semibold text-text">
                Kenapa ditolak? Alasan ini tersimpan bersama namamu.
              </label>
              <textarea
                id={`reason-${proposal.id}`}
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: keputusan belum final, tunggu rapat Senin"
                className="w-full resize-y rounded-[12px] border border-line-strong bg-bg p-2.5 text-xs text-text placeholder:text-text-faint focus:border-amber focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <Button variant="danger" size="sm" type="submit" disabled={reason.trim().length < 3 || reject.isPending}>
                  <X className="w-3.5 h-3.5" strokeWidth={2} />
                  {reject.isPending ? 'Menyimpan...' : 'Tolak usulan'}
                </Button>
                <Button variant="ghost" size="sm" type="button" onClick={() => setRejecting(false)}>
                  Batal
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                size="sm"
                onClick={() => setConfirming(true)}
                disabled={!mayDecide || busy}
                aria-describedby={mayDecide ? undefined : `blocked-${proposal.id}`}
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2} />
                Setujui
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRejecting(true)}
                disabled={!mayDecide || busy}
                aria-describedby={mayDecide ? undefined : `blocked-${proposal.id}`}
              >
                <X className="w-3.5 h-3.5" strokeWidth={2} />
                Tolak
              </Button>
            </div>
          )}

          {serverError && (
            <p role="alert" className="m-0 text-xs text-st-conflict">
              {serverError}
            </p>
          )}
        </div>
      )}

      {isApproved && (
        <p className="m-0 inline-flex items-center gap-2 text-xs font-semibold text-ok">
          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
          Disetujui oleh {proposal.decided_by}
          {proposal.decided_at && (
            <span className="font-normal text-text-dim">{formatDateTimeId(proposal.decided_at)}</span>
          )}
        </p>
      )}

      {isRejected && (
        <div className="space-y-1.5 text-xs">
          <p className="m-0 inline-flex items-center gap-2 font-semibold text-text-dim">
            <XCircle className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
            Ditolak oleh {proposal.decided_by}
            {proposal.decided_at && (
              <span className="font-normal text-text-faint">{formatDateTimeId(proposal.decided_at)}</span>
            )}
          </p>
          {proposal.reason && (
            <p className="m-0 rounded-[12px] border border-line bg-bg-2/70 px-3 py-2 leading-relaxed text-text-dim">
              <span className="font-semibold text-text">Alasan: </span>
              {proposal.reason}
            </p>
          )}
        </div>
      )}

      {isApproved && impact && <ApprovalImpactPanel result={impact} />}
    </Card>
  )
}
