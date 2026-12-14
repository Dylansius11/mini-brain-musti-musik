import { useReducedMotion } from 'motion/react'
import { cn } from '../../lib/format'

const WHITE_KEY_COUNT = 14
// Black key positions after white key indices (C, D, _, F, G, A, _ across 2 octaves)
const BLACK_KEY_AFTER = new Set([0, 1, 3, 4, 5, 7, 8, 10, 11, 12])

interface KeyboardLoaderProps {
  label?: string
  className?: string
}

export function KeyboardLoader({
  label = 'Membaca aturan dan data...',
  className,
}: KeyboardLoaderProps) {
  const reduceMotion = useReducedMotion()

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'inline-flex flex-col sm:flex-row sm:items-center gap-3.5 rounded-card border border-line bg-bg-1 px-5 py-4',
        className,
      )}
    >
      <div
        className="relative inline-flex items-start gap-[2px] h-9 select-none"
        aria-hidden="true"
      >
        {Array.from({ length: WHITE_KEY_COUNT }).map((_, i) => (
          <div key={i} className="relative h-full">
            <span
              style={
                reduceMotion
                  ? undefined
                  : { animationDelay: `${i * 75}ms` }
              }
              className={cn(
                'block w-3 h-8 rounded-b-[4px] rounded-t-[2px] bg-[#F7F5F0] shadow-[0_2px_0_0_#C8C3B8]',
                !reduceMotion && 'loader-key-wave',
              )}
            />
            {BLACK_KEY_AFTER.has(i) && (
              <span className="pointer-events-none absolute top-0 left-[9px] z-10 w-2 h-4.5 rounded-b-[2px] bg-[#0B0B0B] border border-white/10" />
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 text-sm text-text-dim font-medium">
        {reduceMotion && (
          <span className="h-2 w-2 rounded-full bg-amber shrink-0" aria-hidden="true" />
        )}
        <span>{label}</span>
      </div>
    </div>
  )
}
