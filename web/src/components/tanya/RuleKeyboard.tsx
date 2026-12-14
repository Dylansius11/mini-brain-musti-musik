import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Volume2, VolumeX } from 'lucide-react'
import type { Answer, RuleRecord } from '../../api/types'
import { RULE_TITLES } from '../../data/staticCatalog'
import { getSoundEnabled, playKeyTone, setSoundEnabled } from '../../lib/keyAudio'
import { cn, formatDateId } from '../../lib/format'
import { Tooltip } from '../ui/Overlay'
import { SourceKeyChip } from '../SourceKeyChip'

// Structural black-key sharps positioned after natural piano intervals across 20 white keys
const BLACK_KEY_INDICES = new Set([0, 1, 3, 4, 5, 7, 8, 10, 11, 12, 14, 15, 17, 18])

const DOMAIN_SPANS = [
  { label: 'Admin', range: 'K01-K04', cols: 4 },
  { label: 'Trial', range: 'K05-K11', cols: 7 },
  { label: 'Worklist', range: 'K12-K13', cols: 2 },
  { label: 'Onboarding', range: 'K14-K17', cols: 4 },
  { label: 'Kebijakan', range: 'K18-K20', cols: 3 },
]

interface RuleKeyboardProps {
  rules: RuleRecord[]
  activeAnswer: Answer | null
  highlightedRuleId: string | null
  asOf: string
  onHoverRule: (ruleId: string | null) => void
  onSelectRule: (ruleId: string) => void
  compact?: boolean
}

export function RuleKeyboard({
  rules,
  activeAnswer,
  highlightedRuleId,
  asOf,
  onHoverRule,
  onSelectRule,
  compact = false,
}: RuleKeyboardProps) {
  const reduceMotion = useReducedMotion()
  const [soundOn, setSoundOn] = useState(getSoundEnabled)

  const activeRuleIds = new Set(
    (activeAnswer?.sources ?? []).filter((s) => s.toUpperCase().startsWith('K')),
  )
  const isConflict = activeAnswer?.status === 'conflict'
  const isUnknown = activeAnswer?.status === 'unknown'
  const isAmbiguous = activeAnswer?.status === 'ambiguous'

  // Determine conflicting key indices for the dissonant tension arc
  const conflictIndices = isConflict
    ? rules
        .map((r, idx) => (activeRuleIds.has(r.id) ? idx : -1))
        .filter((idx) => idx >= 0)
    : []

  // Soft tone when a new answer lights up rule keys (only if user opted into sound)
  useEffect(() => {
    if (!soundOn || !activeAnswer || activeRuleIds.size === 0) return
    const indices = rules
      .map((r, i) => (activeRuleIds.has(r.id) ? i : -1))
      .filter((i) => i >= 0)
    indices.slice(0, 3).forEach((keyIdx, order) => {
      window.setTimeout(() => {
        playKeyTone(keyIdx, activeAnswer.status === 'conflict' && order > 0)
      }, order * 75)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAnswer])

  const toggleSound = () => {
    const next = !soundOn
    setSoundOn(next)
    setSoundEnabled(next)
    if (next) playKeyTone(5)
  }

  const keyHeight = compact ? 'h-[76px]' : 'h-[104px]'
  const blackHeight = compact ? 'h-[42px]' : 'h-[58px]'

  // Calculate SVG tension arc coordinates in 0..1000 viewBox across 20 keys
  const hasConflictArc = conflictIndices.length >= 2
  const arcX1 = hasConflictArc ? (conflictIndices[0] + 0.5) * 50 : 0
  const arcX2 = hasConflictArc ? (conflictIndices[1] + 0.5) * 50 : 0
  const arcMid = (arcX1 + arcX2) / 2

  const statusLine = (() => {
    if (!activeAnswer) return '20 kunci aturan siap. Arahkan kursor atau tekan tuts untuk membaca.'
    if (isConflict) {
      return `Disonansi: ${Array.from(activeRuleIds).join(' & ')} saling bertentangan`
    }
    if (isUnknown) {
      return 'Hening: tidak ada aturan yang menjawab. Itu hasilnya, bukan error.'
    }
    if (isAmbiguous) {
      return `Data ambigu: ${activeAnswer.candidates.length} kandidat murid perlu dipilih`
    }
    if (activeRuleIds.size > 0) {
      return `Sumber aktif: ${Array.from(activeRuleIds).join(', ')}`
    }
    const dataSources = activeAnswer.sources.filter((s) => !s.startsWith('K'))
    if (dataSources.length > 0) {
      return `Dijawab dari data: ${dataSources.join(', ')}`
    }
    return '20 kunci aturan'
  })()

  return (
    <section
      id="rule-keyboard"
      aria-label="Papan Tuts 20 Aturan Musti Musik"
      className="rounded-[16px] border border-line-strong bg-bg-1 p-4 sm:p-5 space-y-3"
    >
      {/* Console Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-amber">
            K01 - K20
          </span>
          <span className="h-3.5 w-px bg-line-strong hidden sm:inline-block" aria-hidden="true" />
          <p
            className={cn(
              'text-xs m-0 truncate',
              isConflict
                ? 'text-st-conflict font-semibold'
                : isAmbiguous
                  ? 'text-st-ambiguous font-semibold'
                  : activeRuleIds.size > 0
                    ? 'text-text font-semibold'
                    : 'text-text-dim',
            )}
          >
            {statusLine}
          </p>
        </div>

        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Matikan suara tuts' : 'Nyalakan suara tuts'}
          className={cn(
            'inline-flex items-center gap-1.5 min-h-[34px] rounded-pill border px-2.5 text-[11px] font-semibold transition-colors cursor-pointer shrink-0',
            soundOn
              ? 'border-amber/45 bg-amber/12 text-amber'
              : 'border-line bg-bg-2 text-text-dim hover:text-text',
          )}
        >
          {soundOn ? (
            <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <VolumeX className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{soundOn ? 'Suara aktif' : 'Suara mati'}</span>
        </button>
      </div>

      {/* Scrollable 20-key piano bed (full width on desktop, scrollable without page overflow on mobile) */}
      <div className="overflow-x-auto scroll-x-hint pb-1">
        <div className="min-w-[740px] relative">
          {/* Domain rail aligned with the 20 keys */}
          <div className="grid grid-cols-20 gap-[3px] mb-2">
            {DOMAIN_SPANS.map((span) => (
              <div
                key={span.label}
                style={{ gridColumn: `span ${span.cols} / span ${span.cols}` }}
                className="flex items-center justify-between border-b border-line pb-1 px-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-text-faint"
              >
                <span className="truncate">{span.label}</span>
              </div>
            ))}
          </div>

          {/* Conflict dissonant tension arc between the two conflicting keys */}
          {hasConflictArc && (
            <div className="relative h-8 -mb-1 pointer-events-none" aria-hidden="true">
              <svg
                viewBox="0 0 1000 32"
                preserveAspectRatio="none"
                className="w-full h-full overflow-visible"
              >
                <defs>
                  <linearGradient id="dissonance-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#FF7A66" />
                    <stop offset="50%" stopColor="#F2AE4B" />
                    <stop offset="100%" stopColor="#FF7A66" />
                  </linearGradient>
                </defs>
                <motion.path
                  d={`M ${arcX1} 30 Q ${arcMid} 4 ${arcX2} 30`}
                  fill="none"
                  stroke="url(#dissonance-grad)"
                  strokeWidth="2.5"
                  strokeDasharray="5 4"
                  initial={reduceMotion ? false : { pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                />
                <circle cx={arcX1} cy={30} r="3.5" fill="#FF7A66" />
                <circle cx={arcX2} cy={30} r="3.5" fill="#FF7A66" />
              </svg>
              <span
                style={{ left: `${(arcMid / 1000) * 100}%` }}
                className="absolute -top-1 -translate-x-1/2 rounded-pill border border-st-conflict/45 bg-bg-1 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-st-conflict"
              >
                konflik
              </span>
            </div>
          )}

          {/* Piano Keybed Frame */}
          <div className="relative rounded-[10px] bg-[#0B0B0B] p-[5px] pb-[9px] border border-line">
            <div className="grid grid-cols-20 gap-[3px] relative">
              {rules.map((rule, idx) => {
                const isLit = activeRuleIds.has(rule.id)
                const isSuperseded = Boolean(
                  rule.annotation?.toLowerCase().includes('digantikan'),
                )
                const isOnHold = rule.status === 'on_hold'
                const isHighlighted = highlightedRuleId === rule.id
                const isConflictKey = isConflict && isLit
                const conflictOrder = conflictIndices.indexOf(idx)

                // Out-of-phase press depth for conflict vs clean press for answered
                const targetY = reduceMotion
                  ? 0
                  : isConflictKey
                    ? conflictOrder === 0
                      ? 6
                      : 3
                    : isLit
                      ? 5
                      : isHighlighted
                        ? 2
                        : 0

                const keyToneClass = isConflictKey
                  ? 'rule-piano-key-conflict'
                  : isLit
                    ? 'rule-piano-key-lit'
                    : isOnHold
                      ? 'rule-piano-key-hold'
                      : isSuperseded
                        ? 'rule-piano-key-superseded'
                        : 'rule-piano-key-idle'

                const title = RULE_TITLES[rule.id] ?? rule.source

                return (
                  <div key={rule.id} className="relative">
                    <Tooltip
                      content={
                        <div className="space-y-1 max-w-[260px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-amber">{rule.id}</span>
                            <span className="text-[11px] text-text-dim">
                              {rule.source} · {formatDateId(rule.effective_from)}
                            </span>
                          </div>
                          <p className="font-bold text-text m-0">{title}</p>
                          <p className="text-text-dim leading-snug m-0 line-clamp-3">
                            {rule.text}
                          </p>
                        </div>
                      }
                    >
                      <motion.button
                        type="button"
                        onMouseEnter={() => onHoverRule(rule.id)}
                        onMouseLeave={() => onHoverRule(null)}
                        onFocus={() => onHoverRule(rule.id)}
                        onBlur={() => onHoverRule(null)}
                        onClick={() => {
                          playKeyTone(idx, isConflictKey)
                          onSelectRule(rule.id)
                        }}
                        animate={{ y: targetY }}
                        whileTap={reduceMotion ? undefined : { y: 5 }}
                        transition={
                          reduceMotion
                            ? { duration: 0.01 }
                            : isConflictKey && conflictOrder === 1
                              ? { type: 'spring', stiffness: 320, damping: 20, delay: 0.09 }
                              : { type: 'spring', stiffness: 400, damping: 26 }
                        }
                        aria-label={`${rule.id}: ${title}`}
                        aria-pressed={isLit}
                        className={cn(
                          'rule-piano-key w-full pb-2 pt-1',
                          keyHeight,
                          keyToneClass,
                          isHighlighted && !isLit && 'ring-2 ring-amber ring-offset-1 ring-offset-[#0B0B0B]',
                        )}
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full mb-1.5',
                            isConflictKey
                              ? 'bg-ink'
                              : isLit
                                ? 'bg-ink'
                                : isOnHold
                                  ? 'bg-amber'
                                  : isSuperseded
                                    ? 'bg-text-faint/60'
                                    : 'bg-ink/20',
                          )}
                          aria-hidden="true"
                        />
                        <span className="font-mono text-[10px] sm:text-[11px] font-bold tracking-tight leading-none">
                          {rule.id}
                        </span>
                      </motion.button>
                    </Tooltip>

                    {/* Sculptural ebony black key riser between natural intervals */}
                    {BLACK_KEY_INDICES.has(idx) && idx < rules.length - 1 && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'pointer-events-none absolute top-0 -right-[26%] z-10 w-[48%] rounded-b-[4px] bg-gradient-to-b from-[#1A1A1A] via-[#0F0F0F] to-[#050505] border-x border-b border-white/10 shadow-[0_4px_6px_rgba(0,0,0,0.8)]',
                          blackHeight,
                        )}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Quiet staff line when unknown, or pulsing candidate black keys when ambiguous */}
      {isUnknown && (
        <div className="flex items-center gap-3 pt-1">
          <div className="flex-1 space-y-[3px] opacity-30" aria-hidden="true">
            <div className="h-px bg-text-dim" />
            <div className="h-px bg-text-dim" />
            <div className="h-px bg-text-dim" />
          </div>
          <span className="font-mono text-[11px] text-text-dim shrink-0">
            staff hening · 0 sumber
          </span>
          <div className="flex-1 space-y-[3px] opacity-30" aria-hidden="true">
            <div className="h-px bg-text-dim" />
            <div className="h-px bg-text-dim" />
            <div className="h-px bg-text-dim" />
          </div>
        </div>
      )}

      {isAmbiguous && activeAnswer && activeAnswer.candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-line">
          <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-st-ambiguous">
            Kunci data kandidat
          </span>
          {activeAnswer.candidates.map((cand) => (
            <motion.div
              key={cand.id}
              animate={reduceMotion ? undefined : { opacity: [0.78, 1, 0.78] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            >
              <SourceKeyChip sourceId={cand.id} asOf={asOf} />
            </motion.div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-text-faint md:hidden m-0">
        Geser papan tuts ke samping untuk melihat K01 sampai K20.
      </p>
    </section>
  )
}
