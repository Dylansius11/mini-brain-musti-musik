import type { HTMLAttributes, ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/format'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean
  accent?: 'none' | 'amber' | 'ok' | 'conflict' | 'ambiguous'
}

export function Card({
  interactive = false,
  accent = 'none',
  className,
  ...props
}: CardProps) {
  const accentClass =
    accent === 'amber'
      ? 'border-amber/40'
      : accent === 'ok'
        ? 'border-ok/65 shadow-[0_0_0_1px_rgba(189,235,58,0.28)]'
        : accent === 'conflict'
          ? 'border-st-conflict/40'
          : accent === 'ambiguous'
            ? 'border-st-ambiguous/40'
            : ''

  return (
    <div
      className={cn(
        'card-surface p-5',
        interactive && 'card-surface-interactive',
        accentClass,
        className,
      )}
      {...props}
    />
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  disabled,
  ...props
}: ButtonProps) {
  const variantClasses =
    variant === 'primary'
      ? 'bg-amber text-ink font-bold hover:bg-amber-hi active:bg-amber-lo'
      : variant === 'secondary'
        ? 'bg-bg-2 text-text border border-line-strong font-semibold hover:bg-bg-3'
        : variant === 'danger'
          ? 'bg-st-conflict/14 text-st-conflict border border-st-conflict/35 font-semibold hover:bg-st-conflict/20'
          : 'bg-transparent text-text-dim font-semibold hover:text-text hover:bg-bg-2'

  const sizeClasses =
    size === 'sm' ? 'min-h-[38px] px-3.5 text-xs gap-1.5' : 'min-h-[44px] px-5 text-sm gap-2'

  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center rounded-pill transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.97] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100',
        variantClasses,
        sizeClasses,
        className,
      )}
      {...props}
    />
  )
}

interface PillProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: 'default' | 'amber' | 'ok' | 'conflict' | 'ambiguous' | 'dim'
}

export function Pill({ tone = 'default', className, ...props }: PillProps) {
  const toneClass =
    tone === 'amber'
      ? 'bg-amber/14 text-amber border-amber/35'
      : tone === 'ok'
        ? 'bg-ok/14 text-ok border-ok/35'
        : tone === 'conflict'
          ? 'bg-st-conflict/14 text-st-conflict border-st-conflict/35'
          : tone === 'ambiguous'
            ? 'bg-st-ambiguous/14 text-st-ambiguous border-st-ambiguous/35'
            : tone === 'dim'
              ? 'bg-bg-2 text-text-dim border-line'
              : 'bg-bg-2 text-text border-line-strong'

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-0.5 text-xs font-semibold',
        toneClass,
        className,
      )}
      {...props}
    />
  )
}
