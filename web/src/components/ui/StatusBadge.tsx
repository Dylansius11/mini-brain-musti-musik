import { motion, useReducedMotion } from 'motion/react'
import { Check, HelpCircle, Split, GitBranch } from 'lucide-react'
import type { AnswerStatus } from '../../api/types'
import { cn } from '../../lib/format'

const STATUS_META: Record<
  AnswerStatus,
  {
    label: string
    icon: typeof Check
    classes: string
    pulseColor: string
  }
> = {
  answered: {
    label: 'Terjawab',
    icon: Check,
    classes: 'rounded-pill border-amber/45 bg-amber/12 text-amber',
    pulseColor: 'rgba(242, 174, 75, 0.36)',
  },
  unknown: {
    label: 'Tidak tahu',
    icon: HelpCircle,
    classes: 'rounded-pill border-dashed border-st-unknown/45 bg-bg-2/80 text-st-unknown',
    pulseColor: 'rgba(170, 169, 165, 0.28)',
  },
  conflict: {
    label: 'Konflik',
    icon: Split,
    classes: 'rounded-[6px] border-st-conflict/50 bg-st-conflict/14 text-st-conflict',
    pulseColor: 'rgba(255, 122, 102, 0.36)',
  },
  ambiguous: {
    label: 'Ambigu',
    icon: GitBranch,
    classes:
      'rounded-pill border-st-ambiguous/50 bg-st-ambiguous/12 text-st-ambiguous ring-1 ring-st-ambiguous/25 ring-offset-1 ring-offset-bg-1',
    pulseColor: 'rgba(141, 185, 255, 0.36)',
  },
}

interface StatusBadgeProps {
  status: AnswerStatus
  animate?: boolean
  className?: string
}

export function StatusBadge({
  status,
  animate = true,
  className,
}: StatusBadgeProps) {
  const reduceMotion = useReducedMotion()
  const meta = STATUS_META[status]
  const Icon = meta.icon

  return (
    <motion.span
      initial={animate && !reduceMotion ? { opacity: 0, scale: 0.92 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      style={{ ['--pulse-color' as string]: meta.pulseColor }}
      className={cn(
        'inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-bold tracking-wide',
        meta.classes,
        animate && !reduceMotion && 'status-pulse-once',
        className,
      )}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{meta.label}</span>
    </motion.span>
  )
}
