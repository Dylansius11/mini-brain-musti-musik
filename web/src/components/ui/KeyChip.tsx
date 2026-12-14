import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/format'

export type KeyChipVariant = 'white' | 'black' | 'amber'

export function inferKeyVariant(id: string): KeyChipVariant {
  const upper = id.toUpperCase()
  if (upper.startsWith('M')) return 'black'
  if (upper.startsWith('P')) return 'amber'
  return 'white'
}

export interface KeyChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  sourceId: string
  variant?: KeyChipVariant
  interactive?: boolean
}

export const KeyChip = forwardRef<HTMLButtonElement, KeyChipProps>(function KeyChip(
  { sourceId, variant, interactive = true, className, onClick, ...props },
  ref,
) {
  const kind = variant ?? inferKeyVariant(sourceId)
  const variantClass =
    kind === 'white'
      ? 'key-chip-white'
      : kind === 'black'
        ? 'key-chip-black'
        : 'key-chip-amber'

  if (!interactive) {
    return (
      <span
        className={cn('key-chip cursor-default', variantClass, className)}
        aria-label={`Sumber ${sourceId}`}
      >
        {sourceId}
      </span>
    )
  }

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={`Lihat sumber ${sourceId}`}
      className={cn(
        'key-chip',
        variantClass,
        // Invisible expanded hit target for 44px touch accessibility without distorting key proportion
        'after:content-[""] after:absolute after:-inset-y-2 after:-inset-x-1',
        className,
      )}
      {...props}
    >
      {sourceId}
    </button>
  )
})
