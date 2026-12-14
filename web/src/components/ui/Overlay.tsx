import { useEffect, useState, type ReactNode } from 'react'
import * as RadixPopover from '@radix-ui/react-popover'
import * as RadixDialog from '@radix-ui/react-dialog'
import * as RadixTooltip from '@radix-ui/react-tooltip'
import { X } from 'lucide-react'
import { cn } from '../../lib/format'

export function useIsMobile(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < breakpoint : false,
  )

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`)
    const update = () => setIsMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [breakpoint])

  return isMobile
}

interface AdaptiveOverlayProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactNode
  title: string
  children: ReactNode
  contentClassName?: string
}

export function AdaptiveOverlay({
  open,
  onOpenChange,
  trigger,
  title,
  children,
  contentClassName,
}: AdaptiveOverlayProps) {
  const isMobile = useIsMobile()

  if (isMobile) {
    return (
      <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
        <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
          <RadixDialog.Content
            className={cn(
              'fixed inset-x-0 bottom-0 z-50 max-h-[82dvh] overflow-y-auto rounded-t-[24px] border-t border-line-strong bg-bg-1 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-text shadow-2xl',
              contentClassName,
            )}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
            <div className="flex items-center justify-between gap-3 mb-3">
              <RadixDialog.Title className="text-sm font-bold tracking-tight text-text">
                {title}
              </RadixDialog.Title>
              <RadixDialog.Close
                aria-label="Tutup panel"
                className="inline-flex h-11 w-11 items-center justify-center rounded-pill text-text-dim hover:bg-bg-2 hover:text-text cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </RadixDialog.Close>
            </div>
            {children}
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    )
  }

  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          sideOffset={8}
          collisionPadding={16}
          className={cn(
            'radix-popover-content z-50 w-[390px] max-w-[calc(100vw-32px)] max-h-[75dvh] overflow-y-auto rounded-[18px] border border-line-strong bg-bg-1 p-4 text-text shadow-[0_20px_50px_-12px_rgba(0,0,0,0.85),0_0_0_1px_rgba(242,174,75,0.16)]',
            contentClassName,
          )}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
              {title}
            </span>
            <RadixPopover.Close
              aria-label="Tutup popover"
              className="inline-flex h-8 w-8 items-center justify-center rounded-pill text-text-dim hover:bg-bg-2 hover:text-text cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </RadixPopover.Close>
          </div>
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  )
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <RadixTooltip.Provider delayDuration={220} skipDelayDuration={450}>
      {children}
    </RadixTooltip.Provider>
  )
}

interface TooltipProps {
  content: ReactNode
  children: ReactNode
}

export function Tooltip({ content, children }: TooltipProps) {
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content
          sideOffset={6}
          collisionPadding={12}
          className="z-50 max-w-xs rounded-[10px] border border-line-strong bg-bg-2 px-3 py-2 text-xs text-text shadow-xl"
        >
          {content}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  )
}
