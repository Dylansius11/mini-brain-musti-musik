import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Inbox } from 'lucide-react'
import type { ApproveProposalResponse, Person, Proposal, ProposalStatus } from '../../api/types'
import { cn } from '../../lib/format'
import { Card } from '../ui/Primitives'
import { ProposalCard } from './ProposalCard'

type Tab = ProposalStatus | 'all'

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'pending', label: 'Menunggu' },
  { id: 'approved', label: 'Disetujui' },
  { id: 'rejected', label: 'Ditolak' },
  { id: 'all', label: 'Semua' },
]

const EMPTY_COPY: Record<Tab, string> = {
  pending: 'Tidak ada usulan yang menunggu. Tempel potongan chat di atas, lalu tekan Cari usulan.',
  approved: 'Belum ada usulan yang disetujui.',
  rejected: 'Belum ada usulan yang ditolak.',
  all: 'Belum ada usulan sama sekali. Tempel potongan chat di atas, lalu tekan Cari usulan.',
}

interface ProposalInboxProps {
  proposals: Proposal[]
  people: Person[]
  actor: Person | undefined
  domainByRule: Record<string, string>
  impactsById: Record<string, ApproveProposalResponse>
  tab: Tab
  onTabChange: (tab: Tab) => void
  onApproved: (result: ApproveProposalResponse) => void
  onRejected: (proposal: Proposal) => void
}

export type InboxTab = Tab

export function ProposalInbox({
  proposals,
  people,
  actor,
  domainByRule,
  impactsById,
  tab,
  onTabChange,
  onApproved,
  onRejected,
}: ProposalInboxProps) {
  const reduceMotion = useReducedMotion()
  const [announce, setAnnounce] = useState('')

  const counts: Record<Tab, number> = {
    pending: proposals.filter((p) => p.status === 'pending').length,
    approved: proposals.filter((p) => p.status === 'approved').length,
    rejected: proposals.filter((p) => p.status === 'rejected').length,
    all: proposals.length,
  }
  const visible = proposals
    .filter((p) => tab === 'all' || p.status === tab)
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Status usulan" className="inline-flex rounded-pill border border-line-strong bg-bg-1 p-1">
          {TABS.map((t) => {
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onTabChange(t.id)
                  setAnnounce(`${t.label}: ${counts[t.id]} usulan`)
                }}
                className={cn(
                  'inline-flex min-h-[36px] items-center gap-1.5 rounded-pill px-3 text-xs font-semibold transition-colors cursor-pointer',
                  active ? 'bg-amber text-ink' : 'text-text-dim hover:text-text',
                )}
              >
                {t.label}
                <span
                  className={cn(
                    'rounded-pill px-1.5 font-mono text-[10px]',
                    active ? 'bg-ink/15' : 'bg-bg-3 text-text-faint',
                  )}
                >
                  {counts[t.id]}
                </span>
              </button>
            )
          })}
        </div>
        <span className="text-xs text-text-dim">Tersimpan di server, tetap ada setelah dimuat ulang</span>
      </div>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>

      {visible.length === 0 ? (
        <Card className="flex items-start gap-3 text-sm text-text-dim">
          <Inbox className="mt-0.5 h-4 w-4 shrink-0 text-text-faint" strokeWidth={1.75} aria-hidden="true" />
          {EMPTY_COPY[tab]}
        </Card>
      ) : (
        <AnimatePresence initial={false} mode="popLayout">
          {visible.map((p) => (
            <motion.div
              key={p.id}
              layout={!reduceMotion}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            >
              <ProposalCard
                proposal={p}
                people={people}
                actor={actor}
                domain={domainByRule[p.rule_id]}
                impact={impactsById[p.id]}
                onApproved={onApproved}
                onRejected={onRejected}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      )}
    </div>
  )
}
